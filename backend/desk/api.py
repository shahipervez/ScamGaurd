"""The staff area. Every view checks a role, and every decision lands in the audit log."""
from django.core import signing
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import generics, serializers
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import Can
from core.models import District, ModerationAction, audit
from core.privacy import redact
from scams import disputes
from scams.models import Dispute, IdentifierReport, ScamType
from stories import evidence, service
from stories.models import TRICKS, Comment, Evidence, Story, StoryStep

OPEN = ["received", "in_review", "needs_info"]


class QueueStory(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    title = serializers.CharField(source="private_title")
    flags = serializers.ListField(source="review_flags", child=serializers.CharField())
    images = serializers.SerializerMethodField()
    reports = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = ["id", "title", "status", "flags", "images", "reports", "created_at"]

    def get_images(self, s) -> int:
        return len(s.evidence.all())

    def get_reports(self, s) -> int:
        return len(s.identifier_reports.all())


class FlagList(serializers.ListField):
    child = serializers.CharField()


class QueueComment(serializers.ModelSerializer):
    story = serializers.CharField(source="story.public_id")
    story_title = serializers.CharField(source="story.public_title")
    text = serializers.CharField(source="private_body")
    public = serializers.CharField(source="public_body")
    flags = FlagList(source="review_flags")

    class Meta:
        model = Comment
        fields = ["id", "story", "story_title", "text", "public", "flags", "created_at"]


class QueueDispute(serializers.ModelSerializer):
    subject = serializers.SerializerMethodField()
    link = serializers.SerializerMethodField()
    late = serializers.SerializerMethodField()

    class Meta:
        model = Dispute
        fields = ["id", "target_type", "subject", "link", "kind", "message", "contact", "reply", "status", "due_at", "late", "created_at"]

    def get_subject(self, d) -> str:
        t = disputes.target_of(d)
        if t is None:
            return "Record already removed"
        return getattr(t, "masked", None) or getattr(t, "public_title", None) or getattr(t, "title", None) or getattr(t, "public_body", "")

    def get_link(self, d) -> str | None:
        t = disputes.target_of(d)
        return {"story": f"/desk/stories/{getattr(t, 'public_id', '')}", "case": f"/cases/{getattr(t, 'public_id', '')}"}.get(d.target_type) if t else None

    def get_late(self, d) -> bool:
        return d.due_at < timezone.now()


class QueueSerializer(serializers.Serializer):
    stories = QueueStory(many=True)
    comments = QueueComment(many=True)
    disputes = QueueDispute(many=True)


class QueueView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(responses=QueueSerializer)
    def get(self, request):
        return Response(QueueSerializer({
            "stories": Story.objects.filter(status__in=OPEN).prefetch_related("evidence", "identifier_reports").order_by("created_at")[:60],
            "comments": Comment.objects.filter(status="pending").select_related("story").order_by("created_at")[:60],
            "disputes": Dispute.objects.filter(status__in=["open", "credible"]).order_by("due_at")[:60],
        }).data)


class DeskStep(serializers.ModelSerializer):
    text = serializers.CharField(source="public_text", max_length=400)

    class Meta:
        model = StoryStep
        fields = ["text", "trick", "could_stop", "stop_tip"]
        extra_kwargs = {"stop_tip": {"required": False, "allow_blank": True}}


class DeskEvidence(serializers.ModelSerializer):
    boxes = serializers.SerializerMethodField()
    original_url = serializers.SerializerMethodField()
    redacted_url = serializers.SerializerMethodField()
    has_original = serializers.SerializerMethodField()

    class Meta:
        model = Evidence
        fields = ["id", "width", "height", "boxes", "scan", "text_checked", "approved", "has_original", "original_url", "redacted_url"]

    @extend_schema_field(serializers.ListField(child=serializers.ListField(child=serializers.CharField())))
    def get_boxes(self, e):
        return [[str(v) for v in b] for b in e.boxes]

    def get_has_original(self, e) -> bool:
        return bool(e.original)

    def get_original_url(self, e) -> str:
        return f"/api/v1/desk/evidence/view/{evidence.signed(e, 'original')}/"

    def get_redacted_url(self, e) -> str:
        return f"/api/v1/desk/evidence/view/{evidence.signed(e, 'redacted')}/"


class DeskReport(serializers.ModelSerializer):
    value = serializers.CharField(source="identifier.value")
    masked = serializers.CharField(source="identifier.masked")
    kind = serializers.CharField(source="identifier.kind")
    others = serializers.SerializerMethodField()

    class Meta:
        model = IdentifierReport
        fields = ["id", "kind", "value", "masked", "status", "suspicious", "others", "expires_at"]

    def get_others(self, r) -> int:
        """Other people whose report of this is already approved."""
        return r.identifier.live_reports().exclude(reporter_key=r.reporter_key).values("reporter_key").distinct().count()


class DeskStory(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id", read_only=True)
    scam_type = serializers.SlugRelatedField(slug_field="slug", queryset=ScamType.objects.all(), allow_null=True)
    district = serializers.SlugRelatedField(slug_field="slug", queryset=District.objects.all(), allow_null=True)
    steps = DeskStep(many=True)
    evidence = DeskEvidence(many=True, read_only=True)
    reports = DeskReport(source="identifier_reports", many=True, read_only=True)
    flags = FlagList(source="review_flags", read_only=True)
    tricks = serializers.SerializerMethodField()
    has_contact = serializers.SerializerMethodField()
    problems = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = ["id", "status", "hidden", "private_title", "private_body", "public_title", "public_body", "scam_type", "district", "contact_way",
                  "payment_method", "amount_lost", "incident_date", "age_group", "video_url", "display_name", "reporter_note", "reporter_answer", "has_contact",
                  "flags", "steps", "evidence", "reports", "tricks", "problems", "is_sample", "created_at"]
        read_only_fields = ["status", "hidden", "private_title", "private_body", "display_name", "reporter_note", "reporter_answer", "is_sample",
                            "incident_date", "age_group", "contact_way", "payment_method"]

    @extend_schema_field(serializers.DictField(child=serializers.CharField()))
    def get_tricks(self, s):
        return TRICKS

    def get_has_contact(self, s) -> bool:
        return bool(s.reporter_contact)

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_problems(self, s):
        return service.ready_problems(s)

    def update(self, story, data):
        steps = data.pop("steps", None)
        data = {k: redact(v) if k in {"public_title", "public_body"} else v for k, v in data.items()}
        story = super().update(story, data)
        if steps is not None:
            story.steps.all().delete()
            StoryStep.objects.bulk_create(StoryStep(story=story, order=i, **{**s, "public_text": redact(s["public_text"])[:400],
                                                                             "stop_tip": redact(s.get("stop_tip", ""))[:300]})
                                          for i, s in enumerate(steps))
        return story


class DeskStoryView(generics.RetrieveUpdateAPIView):
    permission_classes = [Can("moderate")]
    serializer_class = DeskStory
    queryset = Story.objects.all()
    lookup_field = "public_id"
    http_method_names = ["get", "patch"]

    def perform_update(self, serializer):
        audit(self.request.user, "edited", serializer.save(), ", ".join(serializer.validated_data))


class DecideStory(serializers.Serializer):
    action = serializers.ChoiceField(["review", "publish", "ask", "reject", "unpublish"])
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True)

    def validate(self, data):
        if data["action"] in {"ask", "reject"} and len(data.get("note", "").strip()) < 5:
            raise serializers.ValidationError({"note": "Tell the writer why, in a sentence."})
        return data


class DecideStoryView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(request=DecideStory, responses=DeskStory)
    def post(self, request, public_id):
        s = DecideStory(data=request.data)
        s.is_valid(raise_exception=True)
        story = get_object_or_404(Story, public_id=public_id)
        try:
            service.decide(story, s.validated_data["action"], s.validated_data.get("note", ""), request.user)
        except service.NotReady as e:
            raise serializers.ValidationError({"detail": e.args[0]}) from e
        return Response(DeskStory(story).data)


class ContactSerializer(serializers.Serializer):
    contact = serializers.CharField()


class RevealContactView(APIView):
    """Opening the writer's contact is itself recorded."""
    permission_classes = [Can("moderate")]

    @extend_schema(request=None, responses=ContactSerializer)
    def post(self, request, public_id):
        story = get_object_or_404(Story, public_id=public_id)
        audit(request.user, "opened reporter contact", story)
        return Response({"contact": story.reporter_contact})


class EvidenceEdit(serializers.Serializer):
    boxes = serializers.ListField(child=serializers.ListField(min_length=4, max_length=5), max_length=80, required=False,
                                  help_text="[x, y, width, height, reason] in picture pixels.")
    approved = serializers.BooleanField(required=False)


class EvidenceView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(request=EvidenceEdit, responses=DeskEvidence)
    def patch(self, request, pk):
        row = get_object_or_404(Evidence, pk=pk)
        s = EvidenceEdit(data=request.data)
        s.is_valid(raise_exception=True)
        if not row.original:
            raise serializers.ValidationError({"detail": "The original was deleted, so this picture cannot be changed."})
        if "boxes" in s.validated_data:
            try:
                row.boxes = evidence.clean_boxes([[*b, "added"][:5] for b in s.validated_data["boxes"]], row.width, row.height)
            except (TypeError, ValueError) as e:
                raise serializers.ValidationError({"boxes": "Each box needs four numbers."}) from e
            evidence.unpublish(row)  # changed boxes always need a new approval
            row.save()
        if s.validated_data.get("approved"):
            evidence.approve(row)
            audit(request.user, "approved picture", row, f"{len(row.boxes)} areas hidden")
        elif "approved" in s.validated_data:
            evidence.unpublish(row)
            row.save()
            audit(request.user, "removed picture", row)
        return Response(DeskEvidence(row).data)


class EvidenceFileView(APIView):
    """A picture for staff eyes: signed link, five minutes, and the role is checked as well."""
    permission_classes = [Can("moderate")]

    @extend_schema(exclude=True)
    def get(self, request, token):
        try:
            pk, view = evidence.unsign(token)
        except signing.BadSignature as e:
            raise NotFound("This link has expired. Reload the page.") from e
        row = get_object_or_404(Evidence, pk=pk)
        if not row.original:
            raise NotFound("The original was deleted.")
        if view == "original":
            audit(request.user, "viewed original picture", row)
        res = HttpResponse(evidence.preview(row, view)[0], content_type="image/webp")
        res["Cache-Control"] = "private, no-store"
        return res


class DecideInput(serializers.Serializer):
    approve = serializers.BooleanField()


class DecideReportView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(request=DecideInput, responses=DeskReport)
    def post(self, request, pk):
        s = DecideInput(data=request.data)
        s.is_valid(raise_exception=True)
        report = get_object_or_404(IdentifierReport, pk=pk)
        service.decide_report(report, s.validated_data["approve"], request.user)
        return Response(DeskReport(report).data)


class DecideCommentView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(request=DecideInput, responses={204: None})
    def post(self, request, pk):
        s = DecideInput(data=request.data)
        s.is_valid(raise_exception=True)
        comment = get_object_or_404(Comment, pk=pk)
        comment.public_body = redact(comment.private_body)
        comment.status = "approved" if s.validated_data["approve"] else "rejected"
        comment.save()
        audit(request.user, f"{comment.status} comment", comment)
        return Response(status=204)


class ResolveInput(serializers.Serializer):
    action = serializers.ChoiceField(["credible", "uphold", "reject"])
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)
    publish_reply = serializers.BooleanField(required=False)


class ResolveDisputeView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(request=ResolveInput, responses=QueueDispute)
    def post(self, request, pk):
        s = ResolveInput(data=request.data)
        s.is_valid(raise_exception=True)
        dispute = get_object_or_404(Dispute, pk=pk)
        d = s.validated_data
        disputes.resolve(dispute, d["action"], request.user, d.get("note", ""), d.get("publish_reply", False))
        return Response(QueueDispute(dispute).data)


class AuditSerializer(serializers.ModelSerializer):
    actor = serializers.CharField(source="actor.username", default="", allow_null=True)

    class Meta:
        model = ModerationAction
        fields = ["id", "actor", "action", "target_type", "target_id", "note", "created_at"]


class AuditView(generics.ListAPIView):
    permission_classes = [Can("audit")]
    serializer_class = AuditSerializer
    queryset = ModerationAction.objects.select_related("actor")
