"""Emergency mode: the ordered steps with live contacts, an editable GD draft, and a PDF evidence pack.

Nothing a person types here is stored. The draft and the PDF are made, sent back, and forgotten.
"""
import json

from django.conf import settings
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from checker import ocr
from core.models import District
from core.seed.emergency import CHOICES, STEPS
from stories.evidence import scan

from . import papers
from .models import EmergencyContact

MAX_PICTURES = 8


class HelpLine(serializers.ModelSerializer):
    checked = serializers.DateField(source="checked_at", allow_null=True,
                                    help_text="When we last saw this number on an official page. Empty: not confirmed yet.")

    class Meta:
        model = EmergencyContact
        fields = ["name", "name_bn", "number", "group", "purpose", "purpose_bn", "payment_method", "source_url", "checked"]


EmergencyStep = inline_serializer("EmergencyStep", {
    "slug": serializers.CharField(), "group": serializers.CharField(help_text="Which contacts belong here."),
    "title": serializers.CharField(), "title_bn": serializers.CharField(),
    "do": inline_serializer("ThingToDo", {"text": serializers.CharField(), "text_bn": serializers.CharField()}, many=True),
    "say": inline_serializer("ThingToSay", {"text": serializers.CharField(), "text_bn": serializers.CharField()}, allow_null=True)}, many=True)
EmergencyChoice = inline_serializer("EmergencyChoice", {
    "slug": serializers.CharField(), "label": serializers.CharField(), "label_bn": serializers.CharField(),
    "payment_method": serializers.CharField(), "steps": serializers.ListField(child=serializers.CharField())}, many=True)


def pair(p):
    return {"text": p[0], "text_bn": p[1]}


class EmergencyView(APIView):
    """Everything emergency mode needs in one answer, so the phone app can keep it for when there is no network."""

    @extend_schema(responses=inline_serializer("Emergency", {"choices": EmergencyChoice, "steps": EmergencyStep, "contacts": HelpLine(many=True)}))
    def get(self, request):
        r = Response({
            "choices": [dict(zip(("slug", "label", "label_bn", "payment_method", "steps"), c, strict=True)) for c in CHOICES],
            "steps": [{"slug": s, "group": g, "title": t, "title_bn": b,
                       "do": [pair(d) for d in do], "say": say and pair(say)} for s, g, t, b, do, say in STEPS],
            "contacts": HelpLine(EmergencyContact.objects.all(), many=True).data})
        r["Cache-Control"] = "public, max-age=300"
        return r


class Facts(serializers.Serializer):
    """All optional: an empty part becomes a dotted line to fill in by hand."""
    name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    father = serializers.CharField(max_length=100, required=False, allow_blank=True)
    mother = serializers.CharField(max_length=100, required=False, allow_blank=True)
    address = serializers.CharField(max_length=300, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    station = serializers.CharField(max_length=80, required=False, allow_blank=True, help_text="Police station (thana).")
    district = serializers.SlugRelatedField(slug_field="slug", queryset=District.objects.all(), required=False, allow_null=True)
    date = serializers.DateField(required=False, allow_null=True)
    time = serializers.TimeField(required=False, allow_null=True)
    contact_way = serializers.ChoiceField(list(papers.WAY), required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(list(papers.PAID), required=False, allow_blank=True)
    amount = serializers.IntegerField(min_value=0, max_value=10**10, required=False, allow_null=True)
    transaction_ids = serializers.CharField(max_length=300, required=False, allow_blank=True)
    used = serializers.CharField(max_length=600, required=False, allow_blank=True, help_text="Numbers, accounts, pages or links they used.")
    what = serializers.CharField(max_length=6000, required=False, allow_blank=True)


Draft = inline_serializer("GdDraft", {"en": serializers.CharField(), "bn": serializers.CharField()})


def private(response):
    response["Cache-Control"] = "no-store"
    return response


class DraftView(APIView):
    @extend_schema(request=Facts, responses=Draft)
    def post(self, request):
        s = Facts(data=request.data)
        s.is_valid(raise_exception=True)
        return private(Response({"en": papers.draft_en(s.validated_data), "bn": papers.draft_bn(s.validated_data)}))


class Moment(serializers.Serializer):
    when = serializers.CharField(max_length=60, allow_blank=True)
    text = serializers.CharField(max_length=600)


class Pack(Facts):
    timeline = serializers.CharField(max_length=20000, required=False, allow_blank=True, help_text='JSON: [{"when": "...", "text": "..."}]')
    draft_en = serializers.CharField(max_length=12000, required=False, allow_blank=True)
    draft_bn = serializers.CharField(max_length=12000, required=False, allow_blank=True)
    images = serializers.ListField(child=serializers.FileField(), required=False, max_length=MAX_PICTURES)

    def validate_timeline(self, value):
        try:
            rows = json.loads(value or "[]")
        except ValueError as e:
            raise serializers.ValidationError("Send the timeline as a list.") from e
        s = Moment(data=rows, many=True)
        if not isinstance(rows, list) or len(rows) > 40 or not s.is_valid():
            raise serializers.ValidationError("Use up to 40 moments, each with a short text.")
        return s.validated_data

    def validate_images(self, files):
        out = []
        for f in files:
            if f.size > settings.UPLOAD_MAX_MB * 1024 * 1024:
                raise serializers.ValidationError(f"{f.name[:40]} is too large. Use pictures under {settings.UPLOAD_MAX_MB} MB.")
            raw = f.read()
            if scan(raw) == "infected":
                raise serializers.ValidationError("That file did not pass our virus scan.")
            try:
                out.append(papers.Picture.of(f.name, raw))
            except ocr.BadImage as e:
                raise serializers.ValidationError(f"{f.name[:40]}: {e}") from e
        return out


class PackView(APIView):
    """A PDF for the police station or the bank. Made in memory and never saved."""
    throttle_scope = "pack"

    @extend_schema(request={"multipart/form-data": Pack}, responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY)})
    def post(self, request):
        s = Pack(data=request.data)
        s.is_valid(raise_exception=True)
        return private(HttpResponse(papers.build(s.validated_data), content_type="application/pdf",
                                    headers={"Content-Disposition": 'attachment; filename="scamguard-evidence-pack.pdf"'}))
