"""Family guardian. Someone asks a person they trust "Is this real?". It works only after both have said yes, and either can end it."""
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from checker import service
from core.crypto import keyed_hash
from core.models import public_id

from . import deliver
from .models import GuardianPair, GuardianQuestion

INVITE_HOURS = 48
MOST = 3
ANSWERS = ["fake", "genuine", "call"]


class Member(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class Question(serializers.ModelSerializer):
    name = serializers.SerializerMethodField(help_text="The other person.")

    class Meta:
        model = GuardianQuestion
        fields = ["id", "name", "text", "level", "answer", "note", "created_at", "answered_at"]

    def get_name(self, q) -> str:
        mine = q.pair.asker_id == self.context["user"].pk
        return (q.pair.guardian if mine else q.pair.asker).username


class Family(serializers.Serializer):
    guardians = Member(many=True, help_text="People I can ask.")
    wards = Member(many=True, help_text="People who can ask me.")
    waiting = serializers.IntegerField(help_text="Invitations nobody has accepted yet.")
    asked = Question(many=True)
    to_answer = Question(many=True)
    notified = serializers.BooleanField(help_text="At least one of my devices or emails gets told about questions.")


def live(user):
    return GuardianPair.objects.exclude(accepted_at=None).filter(Q(asker=user) | Q(guardian=user)).select_related("asker", "guardian")


def family_of(user):
    pairs = live(user)
    questions = GuardianQuestion.objects.filter(pair__in=pairs).select_related("pair__asker", "pair__guardian")
    return Family({
        "guardians": [{"id": p.pk, "name": p.guardian.username} for p in pairs if p.asker_id == user.pk],
        "wards": [{"id": p.pk, "name": p.asker.username} for p in pairs if p.guardian_id == user.pk],
        "waiting": GuardianPair.objects.filter(asker=user, accepted_at=None, invited_until__gt=timezone.now()).count(),
        "asked": questions.filter(pair__asker=user)[:20], "to_answer": questions.filter(pair__guardian=user)[:20],
        "notified": user.devices.filter(confirmed=True).exists(),
    }, context={"user": user}).data


def tell(user, title, text):
    """The message itself never goes out: a locked phone may be lying on a table."""
    devices = list(user.devices.filter(confirmed=True))
    deliver.reach([d for d in devices if d.channel != "email"], title, text, "/guardian")
    for d in devices:
        if d.channel == "email":
            deliver.email(d.address, title, f"{text}\n\n{settings.PUBLIC_URL}/guardian")


class Private(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "family"


class FamilyView(Private):
    @extend_schema(responses=Family)
    def get(self, request):
        return Response(family_of(request.user))


class InviteView(Private):
    """The person who wants help makes the invitation. That is the first yes."""

    @extend_schema(request=None, responses={201: inline_serializer("Invitation", {"code": serializers.CharField(), "until": serializers.DateTimeField()})})
    def post(self, request):
        open_ones = GuardianPair.objects.filter(asker=request.user, accepted_at=None)
        open_ones.delete()  # one open invitation at a time: a lost link stops working
        if GuardianPair.objects.filter(asker=request.user).count() >= MOST:
            raise serializers.ValidationError({"detail": f"You can have {MOST} people. Remove one first."})
        code = public_id() + public_id()
        until = timezone.now() + timedelta(hours=INVITE_HOURS)
        GuardianPair.objects.create(asker=request.user, code_hash=keyed_hash("invite", code), invited_until=until)
        return Response({"code": code, "until": until}, status=201)


class JoinInput(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    agree = serializers.BooleanField(default=False, help_text="False only looks who is asking.")


class JoinView(Private):
    """The second yes. The code works once."""

    @extend_schema(request=JoinInput, responses=inline_serializer("JoinAnswer", {"name": serializers.CharField(), "joined": serializers.BooleanField()}))
    def post(self, request):
        s = JoinInput(data=request.data)
        s.is_valid(raise_exception=True)
        with transaction.atomic():
            pair = GuardianPair.objects.select_for_update(of=("self",)).select_related("asker").filter(
                code_hash=keyed_hash("invite", s.validated_data["code"].strip()), accepted_at=None, invited_until__gt=timezone.now()).first()
            if not pair:
                raise serializers.ValidationError({"code": "This invitation has ended or was used. Ask for a new one."})
            if pair.asker_id == request.user.pk:
                raise serializers.ValidationError({"code": "This is your own invitation. Send the link to the person you trust."})
            if s.validated_data["agree"]:
                if live(request.user).filter(asker=pair.asker, guardian=request.user).exists():
                    pair.delete()  # they said yes before
                    return Response({"name": pair.asker.username, "joined": True})
                pair.guardian, pair.accepted_at = request.user, timezone.now()
                pair.save()
        if pair.accepted_at:
            tell(pair.asker, "Your family guardian said yes", f"{request.user.username} can now answer when you ask \"Is this real?\"")
        return Response({"name": pair.asker.username, "joined": bool(pair.accepted_at)})


class PairView(Private):
    @extend_schema(responses={204: None})
    def delete(self, request, pk):
        get_object_or_404(live(request.user), pk=pk).delete()  # their questions go with it
        return Response(status=204)


class AskInput(serializers.Serializer):
    text = serializers.CharField(max_length=6000)


class AskView(Private):
    @extend_schema(request=AskInput, responses=Family)
    def post(self, request):
        s = AskInput(data=request.data)
        s.is_valid(raise_exception=True)
        pairs = [p for p in live(request.user) if p.asker_id == request.user.pk]
        if not pairs:
            raise serializers.ValidationError({"detail": "Nobody has accepted your invitation yet."})
        text = s.validated_data["text"]
        level = service.check(text)["row"].level
        for p in pairs:
            GuardianQuestion.objects.create(pair=p, text=text, level=level)
            tell(p.guardian, f"{request.user.username} asks: is this real?", "Open ScamGuard to see it and answer.")
        return Response(family_of(request.user))


class AnswerInput(serializers.Serializer):
    answer = serializers.ChoiceField(ANSWERS)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class AnswerView(Private):
    @extend_schema(request=AnswerInput, responses=Family)
    def post(self, request, pk):
        q = get_object_or_404(GuardianQuestion.objects.select_related("pair__asker"), pk=pk, pair__guardian=request.user, pair__accepted_at__isnull=False)
        s = AnswerInput(data=request.data)
        s.is_valid(raise_exception=True)
        q.answer, q.note, q.answered_at = s.validated_data["answer"], s.validated_data.get("note", ""), timezone.now()
        q.save()
        tell(q.pair.asker, f"{request.user.username} answered you", "Read the answer before you pay.")
        return Response(family_of(request.user))
