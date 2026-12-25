from django.conf import settings
from django.db import connection
from django.http import JsonResponse
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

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


class SiteSerializer(serializers.Serializer):
    notice = serializers.CharField()
    theme = serializers.DictField(child=serializers.DictField(child=serializers.CharField()))
    push_key = serializers.CharField(help_text="Empty when web push is not connected.")


def active_theme():
    row = ThemeSetting.objects.filter(active=True).first()
    tokens = row.tokens if row else {}
    return {mode: {**base, **(tokens.get(mode) or {})} for mode, base in DEFAULT_THEME.items()}


class SiteView(APIView):
    @extend_schema(responses=SiteSerializer)
    def get(self, request):
        return Response({"notice": SiteSetting.load().notice, "theme": active_theme(),
                         "push_key": settings.VAPID_PUBLIC_KEY})


class DistrictsView(APIView):
    @extend_schema(responses=DistrictSerializer(many=True))
    def get(self, request):
        return Response(DistrictSerializer(District.objects.all(), many=True).data)
