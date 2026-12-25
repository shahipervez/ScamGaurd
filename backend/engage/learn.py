"""Lessons, the scam simulator and what goes with them. Everything here is invented and says so."""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_field, inline_serializer
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from core.seed.learning import POSTERS
from stories.models import TRICKS

from .alerts import Named
from .models import Lesson, SimulatorScenario


class LessonLine(serializers.ModelSerializer):
    class Meta:
        model = Lesson
        fields = ["slug", "title", "minutes", "intro"]


class Quiz(serializers.Serializer):
    q = serializers.CharField()
    options = serializers.ListField(child=serializers.CharField())
    answer = serializers.IntegerField()
    why = serializers.CharField()


class LessonPage(LessonLine):
    body = serializers.ListField(child=serializers.CharField())
    quiz = Quiz(many=True)
    next = serializers.SerializerMethodField()

    class Meta(LessonLine.Meta):
        fields = [*LessonLine.Meta.fields, "body", "quiz", "next"]

    @extend_schema_field(LessonLine(allow_null=True))
    def get_next(self, lesson):
        row = Lesson.objects.filter(published=True, order__gt=lesson.order).first()
        return row and LessonLine(row).data


class ScenarioLine(serializers.ModelSerializer):
    class Meta:
        model = SimulatorScenario
        fields = ["slug", "title", "intro", "channel"]


class ChatReply(serializers.Serializer):
    text = serializers.CharField()
    to = serializers.CharField()


class ChatStep(serializers.Serializer):
    says = serializers.ListField(child=serializers.CharField(), required=False)
    trick = serializers.CharField(required=False)
    why = serializers.CharField(required=False)
    replies = ChatReply(many=True, required=False)
    end = serializers.ChoiceField(["safe", "lost"], required=False)
    result = serializers.CharField(required=False)
    lesson = serializers.CharField(required=False)


class ScenarioPage(ScenarioLine):
    scam_type = Named(allow_null=True)
    steps = serializers.SerializerMethodField()

    class Meta(ScenarioLine.Meta):
        fields = [*ScenarioLine.Meta.fields, "contact_name", "scam_type", "steps"]

    @extend_schema_field(serializers.DictField(child=ChatStep()))
    def get_steps(self, s):
        return {k: {"end": v["end"], "result": v["says"], "lesson": v["lesson"]} if "end" in v else
                {**v, "trick": TRICKS.get(v.get("trick"), "")} for k, v in s.nodes.items()}


class LearnView(APIView):
    @extend_schema(responses=inline_serializer("Learn", {
        "lessons": LessonLine(many=True), "chats": ScenarioLine(many=True), "posters": serializers.ListField(child=serializers.CharField())}))
    def get(self, request):
        return Response({"lessons": LessonLine(Lesson.objects.filter(published=True), many=True).data,
                         "chats": ScenarioLine(SimulatorScenario.objects.filter(published=True), many=True).data, "posters": list(POSTERS)})


class LessonView(generics.RetrieveAPIView):
    serializer_class = LessonPage
    queryset = Lesson.objects.filter(published=True)
    lookup_field = "slug"


class ScenarioView(APIView):
    @extend_schema(responses=ScenarioPage)
    def get(self, request, slug):
        return Response(ScenarioPage(get_object_or_404(SimulatorScenario.objects.select_related("scam_type"), slug=slug, published=True)).data)
