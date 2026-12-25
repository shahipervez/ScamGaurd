from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import sender_key

from . import disputes
from .models import DISPUTE_TARGETS, ScamType


class TypeOption(serializers.ModelSerializer):
    stories = serializers.IntegerField(source="n_stories")
    heard = serializers.SerializerMethodField(help_text="The first thing they say. The library lists scams by it.")

    class Meta:
        model = ScamType
        fields = ["slug", "name", "name_bn", "where", "summary", "heard", "sensitive", "stories"]

    @extend_schema_field(serializers.CharField())
    def get_heard(self, t):
        return t.phrases[0]["text"] if t.phrases else ""


class ScamTypesView(APIView):
    @extend_schema(responses=TypeOption(many=True))
    def get(self, request):
        public = Q(stories__status="published", stories__hidden=False)
        return Response(TypeOption(ScamType.objects.annotate(n_stories=Count("stories", filter=public)).order_by("order", "name"), many=True).data)


class NewDispute(serializers.Serializer):
    target_type = serializers.ChoiceField(DISPUTE_TARGETS)
    target_id = serializers.CharField(max_length=300, help_text="The record's ID. For a number, page or website: the number or link itself.")
    kind = serializers.ChoiceField(["wrong", "owner", "takedown", "appeal", "abuse"])
    message = serializers.CharField(min_length=5, max_length=3000)
    contact = serializers.CharField(max_length=120, required=False, allow_blank=True)
    reply = serializers.CharField(max_length=600, required=False, allow_blank=True, help_text="A public reply from the owner, shown only after review.")
    website = serializers.CharField(required=False, allow_blank=True, help_text="Leave empty.")

    def validate_website(self, value):
        if value:
            raise serializers.ValidationError("Leave this empty.")
        return value


class DisputeReceived(serializers.Serializer):
    days = serializers.IntegerField(help_text="We answer within this many days.")


class DisputesView(APIView):
    """The answer is the same whether or not we hold a record, so nobody can use this to look a number up."""
    throttle_scope = "dispute"

    @extend_schema(request=NewDispute, responses={202: DisputeReceived})
    def post(self, request):
        s = NewDispute(data=request.data)
        s.is_valid(raise_exception=True)
        data = {k: v for k, v in s.validated_data.items() if k != "website"}
        disputes.open_dispute(data, sender_key(request))
        return Response({"days": disputes.REVIEW_TIME.days}, status=202)
