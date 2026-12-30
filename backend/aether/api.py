from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from checker import ocr

from . import mind


class AetherInput(serializers.Serializer):
    text = serializers.CharField(max_length=6000, required=False, allow_blank=True)
    image = serializers.FileField(required=False, help_text="A screenshot: JPG, PNG or WebP.")
    lang = serializers.ChoiceField(["en", "bn"], required=False, allow_blank=True, help_text="Empty: the language of the message.")
    topic = serializers.SlugField(required=False, allow_blank=True, help_text="The topic of the last answer, so that \"what now?\" makes sense.")

    def validate(self, data):
        if not data.get("image") and not data.get("text", "").strip():
            raise serializers.ValidationError({"text": "Write or paste something first."})
        if data.get("image") and data["image"].size > settings.UPLOAD_MAX_MB * 1024 * 1024:
            raise serializers.ValidationError({"image": f"Use a picture smaller than {settings.UPLOAD_MAX_MB} MB."})
        return data


class Sign(serializers.Serializer):
    code = serializers.CharField()
    strong = serializers.BooleanField()
    quote = serializers.CharField(allow_blank=True, help_text="The exact words in the message.")
    spans = serializers.ListField(child=serializers.ListField(child=serializers.IntegerField(), min_length=2, max_length=2))
    title = serializers.CharField()
    why = serializers.CharField()
    next = serializers.CharField(allow_blank=True)
    title_bn = serializers.CharField(allow_blank=True)
    why_bn = serializers.CharField(allow_blank=True)
    next_bn = serializers.CharField(allow_blank=True)


class AetherLink(serializers.Serializer):
    to = serializers.CharField()
    label = serializers.CharField()


class AetherReply(serializers.Serializer):
    kind = serializers.CharField(help_text="verdict, link (only a link was given), about, next, paid, threat, hurt, secret, deal, hello, thanks, short or lost.")
    mood = serializers.ChoiceField(["rest", "none", "careful", "high", "help"], help_text="How AETHER looks while it says this.")
    level = serializers.ChoiceField(["high", "careful", "none"], allow_null=True, help_text="Set by fixed rules only.")
    lang = serializers.ChoiceField(["en", "bn"])
    say = serializers.CharField()
    text = serializers.CharField(allow_blank=True, help_text="The message that was read. Not stored.")
    signs = Sign(many=True)
    steps = serializers.ListField(child=serializers.CharField())
    facts = serializers.ListField(child=serializers.CharField(), required=False)
    links = AetherLink(many=True)
    topic = serializers.CharField(allow_blank=True)
    check = serializers.CharField(allow_null=True, help_text="ID of the shareable result.")
    written_by = serializers.ChoiceField(["rules", "ai"])


class AetherView(APIView):
    """Talk to AETHER. Nothing said here is stored."""
    throttle_scope = "check"

    @extend_schema(request={"application/json": AetherInput, "multipart/form-data": AetherInput}, responses=AetherReply)
    def post(self, request):
        s = AetherInput(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        text, source = d.get("text", ""), "text"
        if d.get("image"):
            source = "image"
            text = ocr.read_upload(d["image"])
        answer = Response(AetherReply(mind.reply(text, d.get("lang", ""), d.get("topic", ""), source)).data)
        answer["Cache-Control"] = "no-store"
        return answer
