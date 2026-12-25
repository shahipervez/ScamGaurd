"""Collected news and videos: the public list, pasted links, and the staff side of sources."""
import re
from urllib.parse import urlsplit

from django.db.models import Exists, OuterRef, Prefetch, Q
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.clickjacking import xframe_options_sameorigin
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from core import services
from core.api import Can, Pages
from core.models import District, audit
from core.privacy import redact
from core.text import language_of, normalise_url, title_key
from scams.models import LegalStatus, ScamType

from . import quota
from .adapters import NotConnected, SourceError, oembed
from .models import CollectedItem, Source, SourceRun
from .pipeline import attach_case, hide_numbers, url_key
from .relevance import may_name_a_person
from .tasks import run_source


def visible():
    """Everything a visitor may see."""
    return CollectedItem.objects.filter(status="published", hidden=False).exclude(case__hidden=True)


class TypeName(serializers.ModelSerializer):
    class Meta:
        model = ScamType
        fields = ["slug", "name", "name_bn"]


class PlaceName(serializers.ModelSerializer):
    class Meta:
        model = District
        fields = ["slug", "name", "name_bn"]


class Coverage(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    source = serializers.CharField(source="source.name")

    class Meta:
        model = CollectedItem
        fields = ["id", "source", "title", "url", "language", "published_at"]


class LatestItem(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    source = serializers.SerializerMethodField()
    video = serializers.CharField(source="external_id", help_text="YouTube video ID, for the official player.")
    scam_type = TypeName(allow_null=True)
    district = PlaceName(allow_null=True)
    case = serializers.CharField(source="case.public_id", allow_null=True, default=None)
    legal_status = serializers.CharField(source="case.legal_status", default="none")
    legal_source = serializers.CharField(source="case.status_source_url", default="")
    also = serializers.SerializerMethodField(help_text="The same event in other outlets.")

    class Meta:
        model = CollectedItem
        fields = ["id", "kind", "title", "summary", "url", "source", "video", "thumbnail_url", "language", "published_at", "scam_type", "district", "case",
                  "legal_status", "legal_source", "also"]

    def get_source(self, i) -> str:
        return i.channel_name or i.source.name

    def get_also(self, i) -> Coverage(many=True):
        return Coverage([o for o in i.case.shown if o.pk != i.pk], many=True).data if i.case_id else []


def latest(items=None):
    """Newest first, one entry per event."""
    at, pk = OuterRef("published_at"), OuterRef("pk")
    newer = visible().filter(case=OuterRef("case")).filter(Q(published_at__gt=at) | Q(published_at=at, pk__gt=pk))
    return ((visible() if items is None else items).filter(Q(case=None) | ~Exists(newer)).select_related("source", "scam_type", "district", "case")
            .prefetch_related(Prefetch("case__items", visible().select_related("source"), to_attr="shown")))


class LatestView(generics.ListAPIView):
    serializer_class = LatestItem
    pagination_class = Pages

    def get_queryset(self):
        p = self.request.query_params
        rows = latest().filter(source__region="world" if p.get("region") == "world" else "bd")
        if p.get("kind") in {"news", "video", "post"}:
            rows = rows.filter(kind=p["kind"])
        for key, field in (("type", "scam_type__slug"), ("district", "district__slug")):
            if p.get(key):
                rows = rows.filter(**{field: p[key]})
        return rows

    @extend_schema(parameters=[OpenApiParameter("region", enum=["bd", "world"]), OpenApiParameter("kind", enum=["news", "video", "post"]),
                               OpenApiParameter("type"), OpenApiParameter("district")])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


POST_HOSTS = re.compile(r"(?:^|\.)(?:facebook\.com|fb\.watch)$")
VIDEO = re.compile(r"(?:youtube\.com/(?:watch\?(?:.*&)?v=|shorts/|live/)|youtu\.be/)([\w-]{11})")


class PastedLink(serializers.Serializer):
    url = serializers.URLField(max_length=800)
    about = serializers.CharField(min_length=8, max_length=160, help_text="One line in the sender's own words. A moderator rewrites it.")
    website = serializers.CharField(required=False, allow_blank=True, help_text="Leave empty.")

    def validate_website(self, value):
        if value:
            raise serializers.ValidationError("Leave this empty.")
        return value

    def validate_url(self, value):
        host = (urlsplit(value).hostname or "").lower()
        if not VIDEO.search(value) and not (POST_HOSTS.search(host) and len(urlsplit(value).path) > 1):
            raise serializers.ValidationError("Paste the link of a public Facebook post or a YouTube video.")
        return value


class PasteLinkView(APIView):
    """A public post someone found. Always read by a moderator. We store the link and one line, never the post."""
    throttle_scope = "submit"

    @extend_schema(request=PastedLink, responses={202: None})
    def post(self, request):
        s = PastedLink(data=request.data)
        s.is_valid(raise_exception=True)
        url, about = s.validated_data["url"], redact(s.validated_data["about"])
        found = VIDEO.search(url)
        url = f"https://www.youtube.com/watch?v={found.group(1)}" if found else normalise_url(url)
        source, _ = Source.objects.get_or_create(slug="facebook-links", defaults={"name": "Links people paste", "kind": "manual"})
        # The answer is the same for a new and a known link.
        CollectedItem.objects.get_or_create(url_key=url_key(url), defaults=dict(
            source=source, kind="video" if found else "post", title=about, title_key=title_key(about), url=url,
            external_id=found.group(1) if found else "", channel_name="YouTube" if found else "Facebook", language=language_of(about),
            published_at=timezone.now(), flags=["Pasted by a visitor"], status="held"))
        return Response(status=202)


FRAME = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="referrer" content="no-referrer">
<style>body{margin:0;font:16px sans-serif}</style>"""


@xframe_options_sameorigin
def embed(request, public_id):
    """Meta's own embed code, alone in a sandboxed frame so its script never touches our page."""
    item = visible().filter(public_id=public_id, kind="post").first()
    if not item:
        raise Http404
    try:
        html = oembed(item.url)
    except (NotConnected, SourceError):
        return HttpResponse(status=503)
    res = HttpResponse(FRAME + html)
    res["Content-Security-Policy"] = ("sandbox allow-scripts allow-popups; default-src 'none'; "
                                      "style-src 'unsafe-inline' https://*.facebook.com https://*.fbcdn.net; "
                                      "script-src 'unsafe-inline' https://connect.facebook.net; frame-src https://www.facebook.com; img-src https: data:")
    return res


# --- Staff ------------------------------------------------------------------------------------------------------

class RunRow(serializers.ModelSerializer):
    class Meta:
        model = SourceRun
        fields = ["id", "started_at", "finished_at", "status", "fetched", "published", "held", "duplicates", "irrelevant", "message"]


class SourceRow(serializers.ModelSerializer):
    health = serializers.CharField(read_only=True)
    runs = serializers.SerializerMethodField()
    items = serializers.SerializerMethodField()

    class Meta:
        model = Source
        fields = ["id", "slug", "name", "kind", "address", "region", "trusted", "enabled", "interval_minutes", "daily_limit", "note", "last_run_at",
                  "last_ok_at", "failures", "health", "items", "runs"]
        read_only_fields = ["last_run_at", "last_ok_at", "failures"]
        extra_kwargs = {"interval_minutes": {"min_value": 15, "max_value": 10080}, "daily_limit": {"min_value": 1, "max_value": 96}}

    def get_runs(self, s) -> RunRow(many=True):
        return RunRow(s.runs.all()[:8], many=True).data

    def get_items(self, s) -> int:
        return s.items.filter(status="published").count()

    def validate(self, data):
        kind = data.get("kind") or getattr(self.instance, "kind", "")
        address = data.get("address", getattr(self.instance, "address", ""))
        if kind in {"rss", "news_sitemap"} and data.get("enabled", getattr(self.instance, "enabled", True)) and not re.match(r"https?://", address):
            raise serializers.ValidationError({"address": "Add the feed's full address before switching this on."})
        return data


class QuotaRow(serializers.Serializer):
    service = serializers.CharField()
    used = serializers.IntegerField()
    limit = serializers.IntegerField()


class ServiceRow(serializers.Serializer):
    name = serializers.CharField()
    connected = serializers.BooleanField()
    setting = serializers.CharField()
    without = serializers.CharField(help_text="What still works without it.")


class SourcesPage(serializers.Serializer):
    sources = SourceRow(many=True)
    quota = QuotaRow(many=True)
    services = ServiceRow(many=True)


class SourcesView(APIView):
    permission_classes = [Can("sources")]

    @extend_schema(responses=SourcesPage)
    def get(self, request):
        return Response(SourcesPage({
            "sources": Source.objects.order_by("-enabled", "name"), "services": services.status(),
            "quota": [{"service": k, "used": quota.used(k), "limit": v} for k, v in quota.LIMITS.items()]}).data)

    @extend_schema(request=SourceRow, responses={201: SourceRow})
    def post(self, request):
        s = SourceRow(data=request.data)
        s.is_valid(raise_exception=True)
        audit(request.user, "added source", s.save())
        return Response(s.data, status=201)


class SourceView(generics.UpdateAPIView):
    permission_classes = [Can("sources")]
    serializer_class = SourceRow
    queryset = Source.objects.all()
    http_method_names = ["patch"]

    def perform_update(self, serializer):
        audit(self.request.user, "changed source", serializer.save(), ", ".join(f"{k}={v}" for k, v in serializer.validated_data.items())[:300])


class RunNowView(APIView):
    permission_classes = [Can("sources")]

    @extend_schema(request=None, responses={202: SourceRow})
    def post(self, request, pk):
        source = get_object_or_404(Source, pk=pk)
        audit(request.user, "ran source", source)
        run_source.delay(source.pk)
        source.refresh_from_db()
        return Response(SourceRow(source).data, status=202)


class DeskItem(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    source = serializers.CharField(source="source.name")
    scam_type = serializers.CharField(source="scam_type.slug", default="")
    district = serializers.CharField(source="district.slug", default="")
    flags = serializers.ListField(child=serializers.CharField())
    names_person = serializers.SerializerMethodField()

    class Meta:
        model = CollectedItem
        fields = ["id", "kind", "title", "summary", "url", "source", "language", "relevance", "flags", "scam_type", "district",
                  "status", "names_person", "published_at"]

    def get_names_person(self, i) -> bool:
        return may_name_a_person(i.title)


class DeskItemsView(generics.ListAPIView):
    permission_classes = [Can("moderate")]
    serializer_class = DeskItem
    pagination_class = Pages

    def get_queryset(self):
        status = self.request.query_params.get("status")
        done = status in {"published", "rejected"}
        rows = CollectedItem.objects.filter(status=status if done else "held").select_related("source", "scam_type", "district")
        return rows.order_by("-fetched_at" if done else "-relevance", "-pk")

    @extend_schema(parameters=[OpenApiParameter("status", enum=["held", "published", "rejected"])])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class DecideItem(serializers.Serializer):
    action = serializers.ChoiceField(["publish", "reject"])
    title = serializers.CharField(max_length=300, required=False)
    scam_type = serializers.SlugRelatedField(slug_field="slug", queryset=ScamType.objects.all(), required=False, allow_null=True)
    district = serializers.SlugRelatedField(slug_field="slug", queryset=District.objects.all(), required=False, allow_null=True)
    legal_status = serializers.ChoiceField(LegalStatus.choices, required=False)
    no_name = serializers.BooleanField(required=False, help_text="The moderator read the title and it names nobody.")


class DecideItemView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(request=DecideItem, responses=DeskItem)
    def post(self, request, public_id):
        item = get_object_or_404(CollectedItem.objects.select_related("source", "case"), public_id=public_id)
        s = DecideItem(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if d["action"] == "reject":
            item.status = "rejected"
            item.save(update_fields=["status"])
            if item.case and not item.case.items.filter(status="published").exists():
                item.case.published = False
                item.case.save()
        else:
            title = hide_numbers(d.get("title") or item.title)
            status = d.get("legal_status", "none")
            named = may_name_a_person(title) and not d.get("no_name")
            if named and status == "none":
                raise serializers.ValidationError({"legal_status": "The title may name a person. Say exactly what the source says about them, "
                                                                   "take the name out, or confirm that it names nobody."})
            if named and not item.source.trusted:
                raise serializers.ValidationError({"title": "Only a recognised news outlet can be the source for a name. Take the name out."})
            item.title, item.title_key = title, title_key(title)
            for f in ("scam_type", "district"):
                if f in d:
                    setattr(item, f, d[f])
            item.status, item.flags = "published", ["Names a person"] if named else []
            item.save()
            if item.case_id is None and (named or item.source.region == "bd" and item.kind == "news"):
                attach_case(item)
            if named:
                case = item.case
                case.names_person, case.legal_status, case.status_source_url, case.status_checked_at = True, status, item.url[:600], timezone.localdate()
                case.save()
            elif item.case and not item.case.published:
                item.case.published = True
                item.case.save()
        audit(request.user, f"{item.status} item", item, item.title[:200])
        return Response(DeskItem(item).data)
