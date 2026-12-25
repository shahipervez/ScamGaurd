from django.conf import settings
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from core import cards
from scams.models import ScamType
from stories.models import Story

from . import ocr
from .models import CheckResult
from .service import NOW, check, public_reasons, utf16

LEVELS = [("high", "High risk"), ("careful", "Be careful"), ("none", "No warning found")]


class CheckInput(serializers.Serializer):
    text = serializers.CharField(max_length=6000, required=False, allow_blank=True, help_text="A message, number or link.")
    image = serializers.FileField(required=False, help_text="A screenshot: JPG, PNG or WebP.")

    def validate(self, data):
        if not data.get("image") and not data.get("text", "").strip():
            raise serializers.ValidationError({"text": "Paste a message, number or link, or add a screenshot."})
        if data.get("image") and data["image"].size > settings.UPLOAD_MAX_MB * 1024 * 1024:
            raise serializers.ValidationError({"image": f"Use a picture smaller than {settings.UPLOAD_MAX_MB} MB."})
        return data


class ScamTypeBrief(serializers.ModelSerializer):
    class Meta:
        model = ScamType
        fields = ["slug", "name", "name_bn", "summary", "sensitive"]



class ReasonSerializer(serializers.Serializer):
    code = serializers.CharField()
    title = serializers.CharField()
    why = serializers.CharField()
    group = serializers.ChoiceField(["message", "link", "reports"])
    spans = serializers.ListField(child=serializers.ListField(child=serializers.IntegerField(), min_length=2, max_length=2),
                                  help_text="[start, end] in the returned text, counted in UTF-16 units as JavaScript does.")


class FoundSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(["phone", "link", "facebook"])
    shown = serializers.CharField()
    reports = serializers.IntegerField(help_text="Independent approved reports. 0 when the publication rules are not met.")
    owner_reply = serializers.CharField(allow_blank=True)


class CheckLine(serializers.Serializer):
    name = serializers.CharField()
    state = serializers.ChoiceField(["done", "failed", "not_connected", "skipped"])
    note = serializers.CharField(allow_blank=True)
    about = serializers.CharField(allow_blank=True)


class SimilarStory(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    title = serializers.CharField(source="public_title")

    class Meta:
        model = Story
        fields = ["id", "title", "amount_lost", "is_sample"]


class SharedResult(serializers.Serializer):
    id = serializers.CharField()
    level = serializers.ChoiceField(LEVELS)
    reasons = ReasonSerializer(many=True)
    what_to_do = serializers.ListField(child=serializers.CharField())
    scam_types = ScamTypeBrief(many=True)
    similar = SimilarStory(many=True)


class CheckOutput(SharedResult):
    text = serializers.CharField(help_text="The text that was checked. For a screenshot, what we could read. It is not stored.")
    language = serializers.CharField()
    found = FoundSerializer(many=True)
    facts = serializers.ListField(child=serializers.CharField())
    checks = CheckLine(many=True)
    explanation = serializers.CharField(allow_blank=True, help_text="Optional wording from an AI model. It never affects the level.")


def similar_stories(types):
    return Story.objects.public().filter(scam_type__in=types).select_related("scam_type")[:3] if types else []


def advice(level, types):
    steps = list(NOW[level])
    if types and level != "none":
        steps += [s for s in types[0].how_to_stop[:2] if s not in steps]
    return steps


class CheckView(APIView):
    """Check a message, number, link or screenshot. The message is not stored."""
    throttle_scope = "check"

    @extend_schema(request={"application/json": CheckInput, "multipart/form-data": CheckInput}, responses=CheckOutput)
    def post(self, request):
        s = CheckInput(data=request.data)
        s.is_valid(raise_exception=True)
        text, source = s.validated_data.get("text", ""), "text"
        if s.validated_data.get("image"):
            source = "image"
            if ocr.status()[0] == "not_connected":
                raise serializers.ValidationError({"image": "Reading screenshots is not connected on this server yet. Type or paste the words instead."})
            try:
                text = ocr.read_text(ocr.open_image(s.validated_data["image"].read()))
            except ocr.BadImage as e:
                raise serializers.ValidationError({"image": str(e)}) from e
            if len(text.strip()) < 4:
                raise serializers.ValidationError({"image": "We could not read any words in that picture. Try a clearer one, or paste the text."})
        result = check(text[:6000], source)
        text = text[:6000].strip()
        at = utf16(text)
        row, analysis = result["row"], result["analysis"]
        return Response(CheckOutput({
            "id": row.public_id, "level": analysis.level, "text": text, "language": row.language,
            "reasons": [{"code": r.code, "title": r.title, "why": r.why, "group": r.group, "spans": [[at(a), at(b)] for a, b in r.spans]}
                        for r in analysis.signals],
            "found": [{"kind": i["kind"], "shown": i["shown"], "reports": i["reports"], "owner_reply": i.get("reply", "")} for i in result["items"]],
            "facts": result["facts"], "checks": result["checks"], "explanation": result["explanation"],
            "what_to_do": advice(analysis.level, result["types"]), "scam_types": result["types"], "similar": similar_stories(result["types"]),
        }).data)


class SharedCheckView(APIView):
    """A shared result: the verdict and general reasons, without the message."""

    @extend_schema(responses=SharedResult)
    def get(self, request, public_id):
        row = get_object_or_404(CheckResult.objects.select_related("scam_type"), public_id=public_id)
        types = [row.scam_type] if row.scam_type and row.level != "none" else []
        return Response(SharedResult({
            "id": row.public_id, "level": row.level, "reasons": [{**r, "group": "message", "spans": []} for r in public_reasons(row)],
            "what_to_do": advice(row.level, types), "scam_types": types, "similar": similar_stories(types)}).data)


def check_card(request, public_id):
    row = CheckResult.objects.select_related("scam_type").filter(public_id=public_id).first()
    if not row:
        raise Http404
    return cards.png(cards.check_card(row))


def pause_card(request):
    return cards.png(cards.pause_card())
