"""Site colours and the words on the homepage. A colour pair people cannot read is refused."""
from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import Can
from core.contrast import DEFAULT_THEME, check_theme
from core.models import SiteSetting, ThemeSetting, audit
from core.views import active_theme
from stories.models import Story


def colours():
    return serializers.DictField(child=serializers.DictField(child=serializers.CharField(max_length=7)))


class LookView(APIView):
    permission_classes = [Can("theme")]
    LookState = inline_serializer("Look", {"theme": colours(), "original": colours()})

    @extend_schema(responses=LookState)
    def get(self, request):
        return Response({"theme": active_theme(), "original": DEFAULT_THEME})

    @extend_schema(request=inline_serializer("LookInput", {"theme": colours()}), responses=LookState)
    def post(self, request):
        theme = request.data.get("theme")
        if not isinstance(theme, dict) or not all(isinstance(v, dict) for v in theme.values()) or set(theme) - set(DEFAULT_THEME):
            raise serializers.ValidationError({"theme": "Send a light and a dark set of colours."})
        errors, _ = check_theme(theme)
        if errors:
            raise serializers.ValidationError({"theme": errors})
        with transaction.atomic():
            ThemeSetting.objects.filter(active=True).update(active=False)
            audit(request.user, "changed site colours", ThemeSetting.objects.create(tokens=theme, created_by=request.user))
        return self.get(request)


class Homepage(serializers.ModelSerializer):
    featured_story = serializers.SlugRelatedField(slug_field="public_id", queryset=Story.objects.public(), allow_null=True, required=False)

    class Meta:
        model = SiteSetting
        fields = ["notice", "featured_story", "updated_at"]


class HomepageView(APIView):
    permission_classes = [Can("content")]

    @extend_schema(responses=Homepage)
    def get(self, request):
        return Response(Homepage(SiteSetting.load()).data)

    @extend_schema(request=Homepage, responses=Homepage)
    def patch(self, request):
        s = Homepage(SiteSetting.load(), data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        audit(request.user, "edited homepage", s.save(), ", ".join(s.validated_data))
        return Response(s.data)
