from datetime import date
from urllib.parse import urlsplit

from django.conf import settings
from django.db.models import Count, F, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_field
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from checker.api import ScamTypeBrief
from checker.ocr import BadImage
from core import cards
from core.api import sender_key
from core.models import District
from core.privacy import personal_kinds, redact
from core.text import registrable_domain
from scams.models import IdentifierKind, ScamType

from . import service
from .models import AGE_GROUPS, CONTACT_WAYS, PAYMENT_METHODS, REACTIONS, TRICKS, Comment, Reaction, Story, StoryStep

VIDEO_SITES = {"youtube.com", "youtu.be", "facebook.com", "fb.watch", "tiktok.com"}


class DistrictBrief(serializers.ModelSerializer):
    class Meta:
        model = District
        fields = ["slug", "name", "name_bn"]


class StepSerializer(serializers.ModelSerializer):
    text = serializers.CharField(source="public_text")
    trick_name = serializers.SerializerMethodField()

    class Meta:
        model = StoryStep
        fields = ["text", "trick", "trick_name", "could_stop", "stop_tip"]

    def get_trick_name(self, step) -> str:
        return TRICKS[step.trick]


class ReactionCounts(serializers.Serializer):
    same = serializers.IntegerField()
    helped = serializers.IntegerField()
    strong = serializers.IntegerField()


class StoryCard(serializers.ModelSerializer):
    """The feed. Reads public fields only: tests/test_leaks.py checks every public serializer."""
    id = serializers.CharField(source="public_id")
    title = serializers.CharField(source="public_title")
    excerpt = serializers.SerializerMethodField()
    scam_type = ScamTypeBrief()
    district = DistrictBrief(allow_null=True)
    name = serializers.CharField(source="display_name", help_text="Empty means anonymous.")
    reactions = serializers.SerializerMethodField()
    comments = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    cluster = serializers.SerializerMethodField()
    cluster_stories = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = ["id", "title", "excerpt", "language", "scam_type", "district", "name", "contact_way", "payment_method", "amount_lost", "reactions",
                  "comments", "image", "cluster", "cluster_stories", "is_sample", "published_at"]

    def get_excerpt(self, s) -> str:
        text = s.public_body
        return text if len(text) <= 260 else text[:260].rsplit(" ", 1)[0] + "..."

    @extend_schema_field(ReactionCounts)
    def get_reactions(self, s):
        return {k: getattr(s, f"n_{k}") for k in REACTIONS}

    def get_comments(self, s) -> int:
        return s.n_comments

    def get_image(self, s) -> str | None:
        first = next((e for e in s.evidence.all() if e.approved and e.public_image), None)
        return first.public_image.url if first else None

    def get_cluster(self, s) -> str | None:
        return s.cluster.public_id if s.cluster else None

    def get_cluster_stories(self, s) -> int:
        return s.n_cluster or 1


class PublicImage(serializers.Serializer):
    url = serializers.CharField()
    width = serializers.IntegerField()
    height = serializers.IntegerField()


class ReportedThing(serializers.Serializer):
    kind = serializers.ChoiceField(IdentifierKind.choices)
    shown = serializers.CharField()
    reports = serializers.IntegerField()


class RelatedStory(serializers.Serializer):
    id = serializers.CharField(source="public_id")
    title = serializers.CharField(source="public_title")
    is_sample = serializers.BooleanField()


class StoryDetail(StoryCard):
    body = serializers.CharField(source="public_body")
    steps = StepSerializer(many=True)
    images = serializers.SerializerMethodField()
    reported = serializers.SerializerMethodField()
    people = serializers.SerializerMethodField()
    month = serializers.SerializerMethodField()
    related = serializers.SerializerMethodField()
    mine = serializers.SerializerMethodField()

    class Meta(StoryCard.Meta):
        fields = [*StoryCard.Meta.fields, "body", "steps", "images", "reported", "people", "month", "video_url", "related", "mine"]

    @extend_schema_field(PublicImage(many=True))
    def get_images(self, s):
        return [{"url": e.public_image.url, "width": e.width, "height": e.height} for e in s.evidence.all() if e.approved and e.public_image]

    @extend_schema_field(ReportedThing(many=True))
    def get_reported(self, s):
        rows = [(r.identifier, r.identifier.public_count()) for r in s.identifier_reports.filter(status="approved").select_related("identifier")]
        return [{"kind": i.kind, "shown": i.masked, "reports": n} for i, n in rows if n]

    def get_people(self, s) -> int:
        return service.people_count(s)

    def get_month(self, s) -> str | None:
        """Only the month: an exact date helps someone recognise the writer."""
        return s.incident_date.strftime("%Y-%m") if s.incident_date else None

    @extend_schema_field(RelatedStory(many=True))
    def get_related(self, s):
        q = Q(scam_type=s.scam_type)
        if s.cluster_id:
            q |= Q(cluster=s.cluster_id)
        rows = Story.objects.public().filter(q).exclude(pk=s.pk).annotate(near=Count("pk", filter=Q(cluster=s.cluster_id) if s.cluster_id else Q(pk=0)))
        return RelatedStory(rows.order_by("-near", "-published_at")[:4], many=True).data

    @extend_schema_field(serializers.ListField(child=serializers.ChoiceField(list(REACTIONS.items()))))
    def get_mine(self, s):
        return list(s.reactions.filter(sender_key=sender_key(self.context["request"])).values_list("kind", flat=True))


def public_stories():
    counts = {f"n_{k}": Count("reactions", filter=Q(reactions__kind=k), distinct=True) for k in REACTIONS}
    return (Story.objects.public().select_related("scam_type", "district", "cluster").prefetch_related("evidence", "steps")
            .annotate(**counts, n_comments=Count("comments", filter=Q(comments__status="approved", comments__hidden=False), distinct=True),
                      n_cluster=Count("cluster__stories", distinct=True,
                                      filter=Q(cluster__stories__status="published", cluster__stories__hidden=False))))


class NewStory(serializers.Serializer):
    title = serializers.CharField(max_length=140, min_length=6)
    body = serializers.CharField(max_length=8000, min_length=40)
    scam_type = serializers.SlugRelatedField(slug_field="slug", queryset=ScamType.objects.all(), required=False, allow_null=True)
    contact_way = serializers.ChoiceField(CONTACT_WAYS, required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(PAYMENT_METHODS, required=False, allow_blank=True)
    amount_lost = serializers.IntegerField(min_value=0, max_value=1_000_000_000, required=False, allow_null=True)
    district = serializers.SlugRelatedField(slug_field="slug", queryset=District.objects.all(), required=False, allow_null=True)
    incident_date = serializers.DateField(required=False, allow_null=True)
    age_group = serializers.ChoiceField(AGE_GROUPS, required=False, allow_blank=True)
    identifiers = serializers.CharField(max_length=1000, required=False, allow_blank=True, help_text="Numbers, pages or links they used.")
    video_url = serializers.URLField(max_length=400, required=False, allow_blank=True)
    display_name = serializers.CharField(max_length=40, required=False, allow_blank=True)
    reporter_contact = serializers.CharField(max_length=120, required=False, allow_blank=True)
    same_as = serializers.CharField(max_length=12, required=False, allow_blank=True, help_text="The story this one matches.")
    images = serializers.ListField(child=serializers.FileField(), required=False, max_length=settings.UPLOAD_MAX_FILES)
    agree = serializers.BooleanField(help_text="It is true as far as I know, and it may be published after review.")
    website = serializers.CharField(required=False, allow_blank=True, help_text="Leave empty. People never see this field.")

    def validate_website(self, value):
        if value:
            raise serializers.ValidationError("Leave this empty.")
        return value

    def validate_agree(self, value):
        if not value:
            raise serializers.ValidationError("Please confirm this before you send it.")
        return value

    def validate_incident_date(self, value):
        if value and value > date.today():
            raise serializers.ValidationError("Choose a day that has already passed.")
        return value

    def validate_display_name(self, value):
        if set(personal_kinds(value)) - {"person"}:
            raise serializers.ValidationError("Use a first name or nickname, not a number or email.")
        return value

    def validate_video_url(self, value):
        if value and registrable_domain(urlsplit(value).hostname or "") not in VIDEO_SITES:
            raise serializers.ValidationError("Use a YouTube, Facebook or TikTok link.")
        return value

    def validate_images(self, files):
        limit = settings.UPLOAD_MAX_MB
        if any(f.size > limit * 1024 * 1024 for f in files):
            raise serializers.ValidationError(f"Use pictures smaller than {limit} MB.")
        return files


class StoryReceived(serializers.Serializer):
    token = serializers.CharField(help_text="The private tracking code. Shown once.")


class StoriesView(generics.ListAPIView):
    serializer_class = StoryCard
    throttle_scope = "submit"

    def get_queryset(self):
        q, p = public_stories(), self.request.query_params
        if p.get("type"):
            q = q.filter(scam_type__slug=p["type"])
        if p.get("district"):
            q = q.filter(district__slug=p["district"])
        if p.get("cluster"):
            q = q.filter(cluster__public_id=p["cluster"])
        return q.order_by("-n_same", "-published_at") if p.get("sort") == "same" else q.order_by(F("published_at").desc(nulls_last=True), "-pk")

    @extend_schema(parameters=[OpenApiParameter("type"), OpenApiParameter("district"), OpenApiParameter("cluster"),
                               OpenApiParameter("sort", enum=["new", "same"])])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(request={"multipart/form-data": NewStory, "application/json": NewStory}, responses={201: StoryReceived})
    def post(self, request):
        s = NewStory(data=request.data)
        s.is_valid(raise_exception=True)
        data = {k: v for k, v in s.validated_data.items() if k not in {"agree", "website", "images"}}
        try:
            _, token = service.receive(data, s.validated_data.get("images", []), author=request.user if request.user.is_authenticated else None,
                                       sender=sender_key(request))
        except BadImage as e:
            raise serializers.ValidationError({"images": str(e)}) from e
        return Response({"token": token}, status=201)


class StoryView(APIView):
    @extend_schema(responses=StoryDetail)
    def get(self, request, public_id):
        return Response(StoryDetail(get_object_or_404(public_stories(), public_id=public_id), context={"request": request}).data)


class ReactInput(serializers.Serializer):
    kind = serializers.ChoiceField(list(REACTIONS.items()))
    on = serializers.BooleanField()


class ReactView(APIView):
    throttle_scope = "react"

    @extend_schema(request=ReactInput, responses=ReactionCounts)
    def post(self, request, public_id):
        s = ReactInput(data=request.data)
        s.is_valid(raise_exception=True)
        story = get_object_or_404(Story.objects.public(), public_id=public_id)
        mine = {"story": story, "kind": s.validated_data["kind"], "sender_key": sender_key(request)}
        if s.validated_data["on"]:
            Reaction.objects.get_or_create(**mine)
        else:
            Reaction.objects.filter(**mine).delete()
        counts = dict(story.reactions.values_list("kind").annotate(n=Count("pk")))
        return Response({k: counts.get(k, 0) for k in REACTIONS})


class CommentSerializer(serializers.ModelSerializer):
    text = serializers.CharField(source="public_body")
    name = serializers.CharField(source="display_name")

    class Meta:
        model = Comment
        fields = ["id", "text", "name", "created_at"]


class NewComment(serializers.Serializer):
    text = serializers.CharField(min_length=2, max_length=1500)
    name = serializers.CharField(max_length=40, required=False, allow_blank=True)
    website = serializers.CharField(required=False, allow_blank=True, help_text="Leave empty.")

    validate_website = NewStory.validate_website
    validate_name = NewStory.validate_display_name


class CommentsView(generics.ListAPIView):
    serializer_class = CommentSerializer
    throttle_scope = "comment"

    def story(self):
        return get_object_or_404(Story.objects.public(), public_id=self.kwargs["public_id"])

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Comment.objects.none()
        return self.story().comments.filter(status="approved", hidden=False)

    @extend_schema(request=NewComment, responses={202: None})
    def post(self, request, public_id):
        """Every comment waits for a moderator, because recovery scammers look for victims here."""
        s = NewComment(data=request.data)
        s.is_valid(raise_exception=True)
        text = s.validated_data["text"]
        Comment.objects.create(story=self.story(), author=request.user if request.user.is_authenticated else None, private_body=text,
                               public_body=redact(text), display_name=s.validated_data.get("name", ""), review_flags=service.flags_for(text),
                               sender_key=sender_key(request))
        return Response(status=202)


class TrackInput(serializers.Serializer):
    token = serializers.CharField(max_length=80)
    answer = serializers.CharField(max_length=4000, required=False, allow_blank=True)
    withdraw = serializers.BooleanField(required=False)


class TrackStatus(serializers.ModelSerializer):
    id = serializers.SerializerMethodField(help_text="Set once the story is public.")
    note = serializers.CharField(source="reporter_note")
    title = serializers.CharField(source="private_title")

    class Meta:
        model = Story
        fields = ["id", "status", "note", "title", "created_at", "published_at"]

    def get_id(self, s) -> str | None:
        return s.public_id if s.status == "published" and not s.hidden else None


class TrackView(APIView):
    """What happened to my story. The code is sent in the body, so it never lands in a server log."""
    throttle_scope = "react"

    @extend_schema(request=TrackInput, responses=TrackStatus)
    def post(self, request):
        s = TrackInput(data=request.data)
        s.is_valid(raise_exception=True)
        story = Story.objects.filter(tracking_hash=service.tracking_hash(s.validated_data["token"].strip())).first()
        if not story:
            raise serializers.ValidationError({"token": "We cannot find a story with that code. Check that you copied all of it."})
        if s.validated_data.get("withdraw"):
            for e in story.evidence.all():
                service.pictures.unpublish(e)
                e.save()
            story.status = "withdrawn"
            story.erase_private()
            story.identifier_reports.all().delete()
        elif s.validated_data.get("answer") and story.status == "needs_info":
            story.reporter_answer, story.status = s.validated_data["answer"], "in_review"
            story.save()
        return Response(TrackStatus(story).data)


def story_card(request, public_id):
    story = Story.objects.public().select_related("scam_type").filter(public_id=public_id).first()
    if not story:
        raise Http404
    kicker = ("Sample. " if story.is_sample else "") + (story.scam_type.name if story.scam_type else "A true story")
    return cards.png(cards.title_card(story.cluster.public_id if story.cluster else story.public_id, story.public_title, kicker), 3600)
