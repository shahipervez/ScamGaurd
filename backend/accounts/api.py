from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.middleware.csrf import get_token
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import Throttled
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .guard import blocked
from .models import User


class MeSerializer(serializers.ModelSerializer):
    abilities = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["username", "email", "role", "abilities"]
        read_only_fields = ["username", "role"]

    def get_abilities(self, user) -> list[str]:
        return sorted(user.abilities)


class SessionSerializer(serializers.Serializer):
    user = MeSerializer(allow_null=True)
    csrf = serializers.CharField()


class CredentialsSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=60)
    password = serializers.CharField(max_length=128)


class RegisterSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["username", "password", "email"]
        extra_kwargs = {"password": {"write_only": True}, "email": {"required": False}}

    def validate(self, data):
        try:
            validate_password(data["password"], User(username=data["username"], email=data.get("email", "")))
        except DjangoValidationError as e:
            raise serializers.ValidationError({"password": e.messages}) from e
        return data

    def create(self, data):
        return User.objects.create_user(**data)


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField()
    user = MeSerializer()


def session_payload(request):
    user = MeSerializer(request.user).data if request.user.is_authenticated else None
    return {"user": user, "csrf": get_token(request)}


class SessionView(APIView):
    """Who is signed in, plus the CSRF token every form needs."""

    @extend_schema(responses=SessionSerializer)
    def get(self, request):
        return Response(session_payload(request))


class RegisterView(APIView):
    throttle_scope = "auth"

    @extend_schema(request=RegisterSerializer, responses={201: SessionSerializer})
    def post(self, request):
        s = RegisterSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = s.save()
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        request.user = user
        return Response(session_payload(request), status=201)


def _check(request):
    s = CredentialsSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    if blocked(request, s.validated_data["username"]):
        raise Throttled(detail="Too many wrong passwords. Wait 15 minutes and try again.")
    user = authenticate(request, **s.validated_data)
    if not user:
        raise serializers.ValidationError({"detail": "That username and password do not match."})
    return user


class LoginView(APIView):
    throttle_scope = "auth"

    @extend_schema(request=CredentialsSerializer, responses=SessionSerializer)
    def post(self, request):
        user = _check(request)
        login(request, user)
        request.user = user
        return Response(session_payload(request))


class LogoutView(APIView):
    @extend_schema(request=None, responses=SessionSerializer)
    def post(self, request):
        if request.auth:
            request.auth.delete()
        logout(request)
        return Response(session_payload(request))


class TokenView(APIView):
    """Sign-in for the phone app. The app keeps the token in the phone's secure storage."""
    throttle_scope = "auth"

    @extend_schema(request=CredentialsSerializer, responses=TokenSerializer)
    def post(self, request):
        user = _check(request)
        token, _ = Token.objects.get_or_create(user=user)
        return Response({"token": token.key, "user": MeSerializer(user).data})


class PasswordSerializer(serializers.Serializer):
    password = serializers.CharField(max_length=128)


class AccountView(APIView):
    """Download everything we hold about you, or delete it."""
    permission_classes = [IsAuthenticated]
    throttle_scope = "auth"

    @extend_schema(responses=serializers.DictField())
    def get(self, request):
        user = request.user
        return Response({
            "username": user.username, "email": user.email, "joined": user.date_joined,
            "stories": [{"id": s.public_id, "status": s.status, "title": s.private_title, "text": s.private_body,
                         "contact": s.reporter_contact, "created": s.created_at} for s in user.stories.all()],
            "comments": [{"story": c.story.public_id, "text": c.private_body, "created": c.created_at}
                         for c in user.comment_set.select_related("story")],
            "guardians": [{"name": p.guardian.username if p.guardian else None, "accepted": p.accepted_at}
                          for p in user.guardians.select_related("guardian")],
            "asked": [{"text": q.text, "answer": q.answer, "created": q.created_at}
                      for p in user.guardians.all() for q in p.questions.all()],
            "alert_devices": [{"channel": d.get_channel_display(), "address": d.address, "scam_types": [x.slug for x in d.scam_types.all()],
                               "districts": [x.slug for x in d.districts.all()], "keywords": d.keywords, "created": d.created_at}
                              for d in user.devices.prefetch_related("scam_types", "districts")],
        })

    @extend_schema(request=PasswordSerializer, responses={204: None})
    def delete(self, request):
        s = PasswordSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if not request.user.check_password(s.validated_data["password"]):
            raise serializers.ValidationError({"password": "That password is not right."})
        user = request.user
        with transaction.atomic():
            # Approved stories stay as anonymous warnings; everything private about them goes.
            for story in user.stories.all():
                story.erase_private()
            user.comment_set.all().delete()
            logout(request)
            user.delete()
        return Response(status=204)
