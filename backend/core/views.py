import re
from datetime import timedelta

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import connection
from django.http import Http404, HttpResponse, JsonResponse
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from engage import deliver
from engage.models import Alert

from .contrast import DEFAULT_THEME
from .models import District, SiteSetting, ThemeSetting


def health(request):
    with connection.cursor() as c:
        c.execute("select 1")
    return JsonResponse({"ok": True})


class DistrictSerializer(serializers.ModelSerializer):
    class Meta:
        model = District
        fields = ["slug", "name", "name_bn", "division", "lat", "lon"]


class UrgentSerializer(serializers.Serializer):
    id = serializers.CharField(source="public_id")
    title = serializers.CharField()


class SiteSerializer(serializers.Serializer):
    notice = serializers.CharField()
    theme = serializers.DictField(child=serializers.DictField(child=serializers.CharField()))
    urgent = UrgentSerializer(allow_null=True, help_text="An urgent alert from the last two days.")
    push_key = serializers.CharField(help_text="Empty when web push is not connected.")


def active_theme():
    row = ThemeSetting.objects.filter(active=True).first()
    tokens = row.tokens if row else {}
    return {mode: {**base, **(tokens.get(mode) or {})} for mode, base in DEFAULT_THEME.items()}


class SiteView(APIView):
    @extend_schema(responses=SiteSerializer)
    def get(self, request):
        urgent = Alert.objects.filter(status="sent", urgent=True, sent_at__gt=timezone.now() - timedelta(days=2)).first()
        return Response(SiteSerializer({"notice": SiteSetting.load().notice, "theme": active_theme(), "urgent": urgent,
                                        "push_key": settings.VAPID_PUBLIC_KEY if deliver.connected()["web"] else ""}).data)


class DistrictsView(APIView):
    @extend_schema(responses=DistrictSerializer(many=True))
    def get(self, request):
        return Response(DistrictSerializer(District.objects.all(), many=True).data)


def media(request, path):
    """Approved, redacted pictures. Kept in caches for an hour only, so a takedown takes effect."""
    if not re.fullmatch(r"[a-z]+/\d{4}/\d{2}/[0-9a-f]+\.(webp|png)", path):
        raise Http404
    try:  # read whole and closed at once: an open file would block a takedown on Windows
        with default_storage.open(path) as f:
            data = f.read()
    except OSError:
        raise Http404 from None
    return HttpResponse(data, content_type="image/" + path.rsplit(".", 1)[1], headers={"Cache-Control": "public, max-age=3600"})
