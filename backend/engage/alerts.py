"""Follow a scam type, district or word. Staff write alerts; an urgent one needs an admin."""
import json
import re

from django.conf import settings
from django.core.cache import cache
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import Can
from core.crypto import keyed_hash
from core.models import District, audit
from core.privacy import personal_kinds
from scams.models import ScamType

from . import deliver
from .models import Alert, Subscription
from .tasks import deliver_alert, manage_url, stop_url, token_for

EXPO_TOKEN = re.compile(r"Expo(nent)?PushToken\[[\w-]{10,60}\]")


class Named(serializers.Serializer):
    slug = serializers.CharField()
    name = serializers.CharField()
    name_bn = serializers.CharField()


class PublicAlert(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    scam_type = Named(allow_null=True)
    district = Named(allow_null=True)

    class Meta:
        model = Alert
        fields = ["id", "title", "body", "urgent", "scam_type", "district", "sent_at"]


Channels = inline_serializer("Channels", {
    "email": serializers.BooleanField(), "web": serializers.BooleanField(),
    "telegram": serializers.CharField(help_text="Address of the public Telegram channel. Empty when it is not connected.")})


class AlertsView(APIView):
    @extend_schema(responses=inline_serializer("AlertsPage", {"alerts": PublicAlert(many=True), "channels": Channels}))
    def get(self, request):
        on, name = deliver.connected(), settings.TELEGRAM_CHANNEL_ID
        rows = Alert.objects.filter(status="sent").select_related("scam_type", "district").order_by(F("sent_at").desc())[:30]
        return Response({"alerts": PublicAlert(rows, many=True).data, "channels": {
            "email": on["email"], "web": on["web"], "telegram": f"https://t.me/{name[1:]}" if on["telegram"] and name.startswith("@") else ""}})


class Choices(serializers.Serializer):
    scam_types = serializers.SlugRelatedField(slug_field="slug", queryset=ScamType.objects.all(), many=True, required=False)
    districts = serializers.SlugRelatedField(slug_field="slug", queryset=District.objects.all(), many=True, required=False)
    keywords = serializers.ListField(child=serializers.CharField(min_length=2, max_length=40), max_length=10, required=False)

    def validate_keywords(self, words):
        return list(dict.fromkeys(w.strip() for w in words))


class SubscribeInput(Choices):
    channel = serializers.ChoiceField(["email", "web", "app"])
    address = serializers.CharField(max_length=2000, help_text="An email, the browser's push subscription as JSON, or the Expo token.")
    alerts = serializers.BooleanField(default=True, help_text="False: only questions from family.")

    def validate(self, data):
        channel, address = data["channel"], data["address"].strip()
        try:
            if channel == "email":
                if not deliver.connected()["email"]:
                    raise serializers.ValidationError({"address": "Email is not connected on this site yet."})
                validate_email(address)
                address = address.lower()
            elif channel == "web":
                info = json.loads(address)
                keys = {k: str(info["keys"][k])[:200] for k in ("p256dh", "auth")}
                if not deliver.push_host_ok(info["endpoint"]):
                    raise ValueError
                address = json.dumps({"endpoint": info["endpoint"], "keys": keys})
            elif not EXPO_TOKEN.fullmatch(address):
                raise ValueError
        except serializers.ValidationError:
            raise
        except Exception as e:
            raise serializers.ValidationError({"address": "Check the email address." if channel == "email" else "This device did not give a valid address."}
                                              ) from e
        data["address"] = address
        # A browser renews its keys now and then; the endpoint is what stays.
        data["address_key"] = keyed_hash("address", json.loads(address)["endpoint"] if channel == "web" else address)
        return data


def set_choices(row, data):
    for field in ("scam_types", "districts"):
        if field in data:
            getattr(row, field).set(data[field])
    if "keywords" in data:
        row.keywords = data["keywords"]


class SubscribeView(APIView):
    throttle_scope = "subscribe"

    @extend_schema(request=SubscribeInput, responses={201: inline_serializer("Subscribed", {
        "token": serializers.CharField(help_text="Empty for email: the link is sent there."), "confirmed": serializers.BooleanField()})})
    def post(self, request):
        s = SubscribeInput(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        user = request.user if request.user.is_authenticated else None
        with transaction.atomic():
            row = Subscription.objects.select_for_update().filter(channel=d["channel"], address_key=d["address_key"]).first()
            new = row is None
            if new:
                row = Subscription(channel=d["channel"], address_key=d["address_key"], alerts=d["alerts"])
                row.token_hash = keyed_hash("manage", token_for(row))
            if d["channel"] != "email" or not row.confirmed:
                # A confirmed email is changed only through its own link, or anybody could change somebody else's choices.
                row.address, row.confirmed = d["address"], d["channel"] != "email"
                row.alerts = row.alerts or d["alerts"]
                if d["channel"] != "email":
                    row.user = user or row.user
                row.save()
                set_choices(row, d)
                row.save()
        if d["channel"] != "email":
            return Response({"token": token_for(row), "confirmed": True}, status=201)
        if cache.add(f"confirm:{row.address_key}", 1, 3600):  # one letter an hour, however often the form is sent
            deliver.email(row.address, "Confirm your ScamGuard alerts",
                          f"Someone, hopefully you, asked for scam alerts at this address.\n\nOpen this link to confirm or change them:\n{manage_url(row)}\n\n"
                          "If it was not you, do nothing. We will not write again.", stop_url(row))
        return Response({"token": "", "confirmed": False}, status=201)


class ManageInput(Choices):
    token = serializers.CharField(max_length=80)
    action = serializers.ChoiceField(["read", "confirm", "save", "stop"])


class SubscriptionState(serializers.Serializer):
    channel = serializers.CharField()
    confirmed = serializers.BooleanField()
    stopped = serializers.BooleanField(default=False)
    scam_types = serializers.ListField(child=serializers.CharField())
    districts = serializers.ListField(child=serializers.CharField())
    keywords = serializers.ListField(child=serializers.CharField())


def find(token):
    return Subscription.objects.filter(token_hash=keyed_hash("manage", token)).first()


class ManageView(APIView):
    """The private link from an email, or the token a device kept."""
    throttle_scope = "react"

    @extend_schema(request=ManageInput, responses=SubscriptionState)
    def post(self, request):
        s = ManageInput(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        row = find(d["token"])
        if not row:
            raise serializers.ValidationError({"token": "This link does not work any more. The alerts may be stopped already."})
        if d["action"] == "confirm":
            row.confirmed = True
            if request.user.is_authenticated:
                row.user = request.user
            row.save()
        elif d["action"] == "save":
            set_choices(row, d)
            row.save()
        state = {"channel": row.channel, "confirmed": row.confirmed, "keywords": row.keywords, "stopped": d["action"] == "stop",
                 "scam_types": [t.slug for t in row.scam_types.all()], "districts": [x.slug for x in row.districts.all()]}
        if d["action"] == "stop":
            row.delete()
        return Response(SubscriptionState(state).data)


class OneClickStopView(APIView):
    """The unsubscribe button inside mail apps (RFC 8058)."""
    authentication_classes = []
    throttle_scope = "react"

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        row = find(request.query_params.get("token", ""))
        if row:
            row.delete()
        return Response(status=204)


# --- Staff ------------------------------------------------------------------------------------------------------

class DeskAlert(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id", read_only=True)
    scam_type = serializers.SlugRelatedField(slug_field="slug", queryset=ScamType.objects.all(), allow_null=True, required=False)
    district = serializers.SlugRelatedField(slug_field="slug", queryset=District.objects.all(), allow_null=True, required=False)
    by = serializers.CharField(source="created_by.username", default="", read_only=True)
    delivery = serializers.DictField(child=serializers.IntegerField(), read_only=True)

    class Meta:
        model = Alert
        fields = ["id", "title", "body", "urgent", "scam_type", "district", "status", "by", "delivery", "sent_at", "created_at"]
        read_only_fields = ["status", "sent_at"]

    def validate(self, data):
        for field in ("title", "body"):
            if personal_kinds(data.get(field, "")):
                raise serializers.ValidationError({field: "Take out names, numbers, links and addresses first."})
        return data


class DeskAlertsView(generics.ListCreateAPIView):
    permission_classes = [Can("content")]
    serializer_class = DeskAlert
    queryset = Alert.objects.select_related("scam_type", "district", "created_by").order_by("status", "-created_at")

    def perform_create(self, serializer):
        audit(self.request.user, "wrote alert", serializer.save(created_by=self.request.user))


class DeskAlertView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [Can("content")]
    serializer_class = DeskAlert
    http_method_names = ["get", "patch", "delete"]
    lookup_field = "public_id"
    queryset = Alert.objects.filter(status="draft")

    def perform_update(self, serializer):
        audit(self.request.user, "edited alert", serializer.save())

    def perform_destroy(self, alert):
        audit(self.request.user, "deleted alert", alert, alert.title)
        alert.delete()


class SendAlertView(APIView):
    permission_classes = [Can("content")]

    @extend_schema(request=None, responses=DeskAlert)
    def post(self, request, public_id):
        with transaction.atomic():
            alert = get_object_or_404(Alert.objects.select_for_update(), public_id=public_id, status="draft")
            if alert.urgent and "alerts" not in request.user.abilities:
                raise PermissionDenied("An urgent alert needs an admin.")
            alert.status, alert.approved_by, alert.sent_at = "sent", request.user, timezone.now()
            alert.save()
            audit(request.user, "sent urgent alert" if alert.urgent else "sent alert", alert)
            transaction.on_commit(lambda: deliver_alert.delay(alert.pk))
        alert.refresh_from_db()
        return Response(DeskAlert(alert).data)
