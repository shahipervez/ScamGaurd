"""Public reading pages: home, library, cases, numbers, search and the site map.

Three kinds of numbers are never mixed: what people told us, what the media reported, and what officials published.
"""
from datetime import timedelta
from functools import reduce
from operator import or_

from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector, TrigramWordSimilarity
from django.db.models import Case as Case_
from django.db.models import Count, F, FloatField, Prefetch, Q, Sum, Value, When
from django.db.models.functions import Greatest, TruncMonth
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_field
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from collector.api import Coverage, LatestItem, PlaceName, TypeName, latest, visible
from core import cards
from core.api import Can, Pages
from core.models import SiteSetting, audit
from core.privacy import personal_kinds
from core.text import extract, normalise
from engage.models import Lesson, SimulatorScenario
from stories.api import StoryCard, StoryDetail, public_stories
from stories.models import AGE_GROUPS, Story

from .models import Case, LegalStatus, OfficialStat, ScamType, TrendSummary

MIN_CELL = 5


def public_cases():
    return (Case.objects.filter(published=True, hidden=False, items__in=visible()).distinct().select_related("scam_type", "district")
            .prefetch_related(Prefetch("items", visible().select_related("source").order_by("published_at"), to_attr="shown")))


# --- Numbers ----------------------------------------------------------------------------------------------------

def safe_cells(counts):
    """Drop groups of 1 to 4 people. If only one group was dropped, total minus the rest would reveal it, so the
    smallest remaining group goes too. Returns (cells, whether anything was dropped)."""
    shown = {k: n for k, n in counts.items() if n >= MIN_CELL}
    dropped = [k for k, n in counts.items() if 0 < n < MIN_CELL]
    if len(dropped) == 1 and shown:
        del shown[min(shown, key=shown.get)]
    return shown, bool(dropped)


def month_keys(n=12):
    d, out = timezone.localdate().replace(day=1), []
    for _ in range(n):
        out.append(d.strftime("%Y-%m"))
        d = (d - timedelta(days=1)).replace(day=1)
    return out[::-1]


def by_month(rows, field):
    counts = dict(rows.annotate(m=TruncMonth(field)).values_list("m").annotate(n=Count("pk", distinct=True)).order_by())
    return {k.strftime("%Y-%m"): n for k, n in counts.items() if k}


class Cell(serializers.Serializer):
    key = serializers.CharField()
    count = serializers.IntegerField(allow_null=True, help_text="Null: fewer than 5, so not shown.")


def cell_list(shown, keys=None):
    if keys is not None:
        return [{"key": k, "count": shown.get(k)} for k in keys]
    return [{"key": k, "count": n} for k, n in sorted(shown.items(), key=lambda x: -x[1])]


class Community(serializers.Serializer):
    total = serializers.IntegerField(allow_null=True, help_text="Null: fewer than 5 reports.")
    lost = serializers.IntegerField(allow_null=True, help_text="Taka, as reported by the writers.")
    districts = Cell(many=True)
    types = Cell(many=True)
    payments = Cell(many=True)
    months = Cell(many=True)
    losses = Cell(many=True, help_text="Taka reported lost each month. Null: fewer than 5 people gave an amount.")
    small_hidden = serializers.BooleanField(help_text="Some groups had fewer than 5 reports and are left out.")


class Media(serializers.Serializer):
    total = serializers.IntegerField()
    districts = Cell(many=True)
    small_hidden = serializers.BooleanField(help_text="Some districts had fewer than 5 cases and are left out.")
    types = Cell(many=True)
    months = Cell(many=True)


class Official(serializers.ModelSerializer):
    class Meta:
        model = OfficialStat
        fields = ["label", "value", "period", "publisher", "source_url", "source_date"]


class Numbers(serializers.Serializer):
    community = Community()
    media = Media()
    official = Official(many=True)


LOSS = {"none": (None, 0), "small": (1, 4_999), "medium": (5_000, 49_999), "large": (50_000, 499_999), "huge": (500_000, None)}
SINCE = {"30": 30, "90": 90, "365": 365}


def community_numbers(p):
    rows = Story.objects.public().filter(is_sample=False)  # invented samples never count
    if p.get("since") in SINCE:
        rows = rows.filter(published_at__gte=timezone.now() - timedelta(days=SINCE[p["since"]]))
    if p.get("type"):
        rows = rows.filter(scam_type__slug=p["type"])
    if p.get("age") in AGE_GROUPS:
        rows = rows.filter(age_group=p["age"])
    if p.get("loss") in LOSS:
        low, high = LOSS[p["loss"]]
        rows = rows.filter(Q(amount_lost__gte=low) if low else Q(amount_lost=0) | Q(amount_lost=None))
        if high:
            rows = rows.filter(amount_lost__lte=high)
    total = rows.count()
    empty = {"total": 0 if not total else None, "lost": None,
             "districts": [], "types": [], "payments": [], "months": [], "losses": [], "small_hidden": bool(total)}
    if total < MIN_CELL:
        return empty

    def group(field):
        return safe_cells(dict(rows.exclude(**{field: None}).exclude(**{field: ""}).values_list(field).annotate(n=Count("pk")).order_by()))
    districts, a = group("district__slug")
    types, b = group("scam_type__slug")
    payments, c = group("payment_method")
    months, d = safe_cells(by_month(rows, "published_at"))
    with_loss = rows.filter(amount_lost__gt=0)
    loss_months, e = safe_cells(by_month(with_loss, "published_at"))
    sums = {k.strftime("%Y-%m"): n for k, n in with_loss.annotate(m=TruncMonth("published_at")).values_list("m").annotate(n=Sum("amount_lost")).order_by() if k}
    return {"total": total, "lost": with_loss.aggregate(s=Sum("amount_lost"))["s"] if with_loss.count() >= MIN_CELL else None,
            "districts": cell_list(districts), "types": cell_list(types), "payments": cell_list(payments), "months": cell_list(months, month_keys()),
            "losses": cell_list({k: sums[k] for k in loss_months}, month_keys()), "small_hidden": a or b or c or d or e}


def media_numbers(p):
    rows = Case.objects.filter(published=True, hidden=False)
    if p.get("since") in SINCE:
        rows = rows.filter(event_date__gte=timezone.localdate() - timedelta(days=SINCE[p["since"]]))
    if p.get("type"):
        rows = rows.filter(scam_type__slug=p["type"])

    def group(field):
        return dict(rows.exclude(**{field: None}).values_list(field).annotate(n=Count("pk")).order_by())
    months = by_month(rows, "event_date")
    districts, small = safe_cells(group("district__slug"))
    return {"total": rows.count(), "districts": cell_list(districts), "small_hidden": small, "types": cell_list(group("scam_type__slug")),
            "months": [{"key": k, "count": months.get(k, 0)} for k in month_keys()]}


class NumbersView(APIView):
    @extend_schema(responses=Numbers, parameters=[
        OpenApiParameter("since", enum=list(SINCE)), OpenApiParameter("type"), OpenApiParameter("loss", enum=list(LOSS)),
        OpenApiParameter("age", enum=list(AGE_GROUPS))])
    def get(self, request):
        p = request.query_params
        return Response(Numbers({"community": community_numbers(p), "media": media_numbers(p), "official": OfficialStat.objects.filter(published=True)}).data)


# --- Cases ------------------------------------------------------------------------------------------------------

class CaseCard(serializers.ModelSerializer):
    id = serializers.CharField(source="public_id")
    scam_type = TypeName(allow_null=True)
    district = PlaceName(allow_null=True)
    outlets = serializers.SerializerMethodField()

    class Meta:
        model = Case
        fields = ["id", "title", "scam_type", "district", "event_date", "legal_status", "outlets"]

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_outlets(self, c):
        return list(dict.fromkeys(i.source.name for i in c.shown))


class CaseDetail(CaseCard):
    coverage = Coverage(source="shown", many=True)
    related = serializers.SerializerMethodField()

    class Meta(CaseCard.Meta):
        fields = [*CaseCard.Meta.fields, "summary", "status_source_url", "status_checked_at", "updated_at", "coverage", "related"]

    @extend_schema_field(CaseCard(many=True))
    def get_related(self, c):
        return CaseCard(public_cases().filter(scam_type=c.scam_type).exclude(pk=c.pk)[:4] if c.scam_type_id else [], many=True).data


class CasesView(generics.ListAPIView):
    serializer_class = CaseCard
    pagination_class = Pages

    def get_queryset(self):
        rows, p = public_cases(), self.request.query_params
        if p.get("type"):
            rows = rows.filter(scam_type__slug=p["type"])
        if p.get("district"):
            rows = rows.filter(district__slug=p["district"])
        if p.get("status") in LegalStatus.values:
            rows = rows.filter(legal_status=p["status"])
        return rows

    @extend_schema(parameters=[OpenApiParameter("type"), OpenApiParameter("district"), OpenApiParameter("status", enum=LegalStatus.values)])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class CaseView(APIView):
    @extend_schema(responses=CaseDetail)
    def get(self, request, public_id):
        return Response(CaseDetail(get_object_or_404(public_cases(), public_id=public_id)).data)


# --- Library ----------------------------------------------------------------------------------------------------

class Phrase(serializers.Serializer):
    text = serializers.CharField()
    meaning = serializers.CharField()


class TrendText(serializers.ModelSerializer):
    cases = serializers.SerializerMethodField()

    class Meta:
        model = TrendSummary
        fields = ["week", "text", "cases"]

    @extend_schema_field(CaseCard(many=True))
    def get_cases(self, t):
        return CaseCard(public_cases().filter(trendsummary=t), many=True).data


class LibraryPage(serializers.ModelSerializer):
    phrases = Phrase(many=True)
    warning_signs = serializers.ListField(child=serializers.CharField())
    how_to_stop = serializers.ListField(child=serializers.CharField())
    after_paying = serializers.ListField(child=serializers.CharField())
    now = serializers.SerializerMethodField(help_text="How this scam is changing. Approved by an admin, or null.")
    reports = serializers.SerializerMethodField(help_text="Community reports by month. Null where fewer than 5.")
    media = serializers.SerializerMethodField(help_text="Media cases by month.")
    cases = serializers.SerializerMethodField()
    stories = serializers.SerializerMethodField()
    others = serializers.SerializerMethodField()

    class Meta:
        model = ScamType
        fields = ["slug", "name", "name_bn", "summary", "how_it_starts", "phrases", "warning_signs", "how_to_stop", "after_paying", "sensitive", "now",
                  "reports", "media", "cases", "stories", "others"]

    @extend_schema_field(TrendText(allow_null=True))
    def get_now(self, t):
        row = t.trends.filter(approved=True, week__gte=timezone.localdate() - timedelta(days=45)).first()
        return TrendText(row).data if row else None

    @extend_schema_field(Cell(many=True))
    def get_reports(self, t):
        return community_numbers({"type": t.slug})["months"]

    @extend_schema_field(Cell(many=True))
    def get_media(self, t):
        return media_numbers({"type": t.slug})["months"]

    @extend_schema_field(CaseCard(many=True))
    def get_cases(self, t):
        return CaseCard(public_cases().filter(scam_type=t)[:5], many=True).data

    @extend_schema_field(StoryCard(many=True))
    def get_stories(self, t):
        return StoryCard(public_stories().filter(scam_type=t).order_by("is_sample", "-published_at")[:3], many=True).data

    @extend_schema_field(TypeName(many=True))
    def get_others(self, t):
        after = ScamType.objects.filter(order__gt=t.order)[:3]
        return TypeName([*after, *ScamType.objects.exclude(pk=t.pk)[:3 - len(after)]], many=True).data


class LibraryView(APIView):
    @extend_schema(responses=LibraryPage)
    def get(self, request, slug):
        return Response(LibraryPage(get_object_or_404(ScamType, slug=slug)).data)


# --- Home -------------------------------------------------------------------------------------------------------

class Home(serializers.Serializer):
    latest = LatestItem(many=True)
    featured = StoryDetail(allow_null=True)
    numbers = Numbers()


class HomeView(APIView):
    @extend_schema(responses=Home)
    def get(self, request):
        pick = SiteSetting.load().featured_story_id
        featured = (pick and public_stories().filter(pk=pick).first()) or public_stories().filter(steps__could_stop=True).order_by(
            "is_sample", "-n_helped", "-published_at").first()
        return Response(Home({
            "latest": latest().filter(source__region="bd")[:4], "featured": featured,
            "numbers": {"community": community_numbers({}), "media": media_numbers({}), "official": []}}, context={"request": request}).data)


# --- Search -----------------------------------------------------------------------------------------------------

class TypeHit(TypeName):
    class Meta(TypeName.Meta):
        fields = [*TypeName.Meta.fields, "summary"]


class SearchResults(serializers.Serializer):
    query = serializers.CharField()
    is_number = serializers.BooleanField(help_text="It holds a number or link. Those are looked up in the checker, by exact match only.")
    types = TypeHit(many=True)
    stories = StoryCard(many=True)
    cases = CaseCard(many=True)
    news = LatestItem(many=True)


def matching(rows, q, fields):
    """Whole words by full-text search, spelling slips by trigrams, and Bangla words with endings by plain containment.
    Postgres splits Bangla differently depending on the server's locale, so containment is what makes it dependable."""
    query, holds = SearchQuery(q, config="simple", search_type="websearch"), Q()
    for word in q.split()[:8]:
        holds &= reduce(or_, (Q(**{f"{f}__icontains": word}) for f in fields))
    return (rows.annotate(hit=SearchVector(*fields, config="simple"), near=TrigramWordSimilarity(q, fields[0]))
            .annotate(holds=Case_(When(holds, then=Value(0.4)), default=Value(0.0), output_field=FloatField()))
            .filter(Q(hit=query) | Q(near__gte=0.5) | Q(holds__gt=0))
            .annotate(score=Greatest(SearchRank(F("hit"), query), F("near") * 0.5, F("holds"), output_field=FloatField())).order_by("-score", "-pk"))


def matching_types(q):
    words = [w for w in normalise(q).text.split() if len(w) > 1]
    scored = []
    for t in ScamType.objects.all():
        name, more = normalise(f"{t.name} {t.name_bn}").text, normalise(f"{t.summary} {' '.join(t.keywords)}").text
        score = sum(3 if w in name else 1 if w in more else 0 for w in words)
        if score:
            scored.append((-score, t.order, t))
    return [t for *_, t in sorted(scored, key=lambda x: x[:2])[:4]]


class SearchView(APIView):
    @extend_schema(responses=SearchResults, parameters=[OpenApiParameter("q", required=True)])
    def get(self, request):
        q = " ".join(request.query_params.get("q", "").replace("\0", "").split())[:100]
        number = bool(extract(q)) or bool(set(personal_kinds(q)) - {"person"})
        found = {"query": q, "is_number": number, "types": [], "stories": [], "cases": [], "news": []}
        if len(q) >= 2 and not number:
            hits = list(matching(Case.objects.filter(published=True, hidden=False), q, ["title", "summary"]).values_list("pk", flat=True)[:10])
            found |= {
                "types": matching_types(q), "stories": matching(public_stories(), q, ["public_title", "public_body"])[:10],
                "cases": public_cases().filter(pk__in=hits),
                "news": latest(matching(visible(), q, ["title"]).exclude(case__in=hits))[:10]}
        return Response(SearchResults(found).data)


# --- Site map and share pictures --------------------------------------------------------------------------------

class PageLink(serializers.Serializer):
    path = serializers.CharField()
    updated = serializers.DateField(allow_null=True)


class SiteMapView(APIView):
    """Every page worth indexing. Sample stories are left out."""

    @extend_schema(responses=PageLink(many=True))
    def get(self, request):
        def on(kind):
            return {"lesson": Lesson, "chat": SimulatorScenario}[kind].objects.filter(published=True).values_list("slug", flat=True)
        pages = [{"path": p, "updated": None} for p in (
            "/", "/detector", "/deal", "/database", "/map", "/research", "/report", "/vault", "/tracker", "/aether", "/lookalike", "/recover",
            "/alerts", "/stories", "/library", "/latest", "/videos", "/cases", "/learn", "/emergency", "/pages/about")]
        pages += [{"path": f"/library/{s}", "updated": None} for s in ScamType.objects.values_list("slug", flat=True)]
        pages += [{"path": f"/learn/lesson/{s}", "updated": None} for s in on("lesson")]
        pages += [{"path": f"/learn/chat/{s}", "updated": None} for s in on("chat")]
        pages += [{"path": f"/stories/{i}", "updated": d and d.date()} for i, d in
                  Story.objects.public().filter(is_sample=False).order_by("-published_at").values_list("public_id", "published_at")[:20000]]
        pages += [{"path": f"/cases/{c.public_id}", "updated": c.updated_at.date()} for c in public_cases()[:20000]]
        return Response(PageLink(pages, many=True).data)


def case_card(request, public_id) -> HttpResponse:
    case = get_object_or_404(public_cases(), public_id=public_id)
    return cards.png(cards.title_card(case.public_id, case.title, "In the news"), 3600)


def type_card(request, slug) -> HttpResponse:
    t = get_object_or_404(ScamType, slug=slug)
    return cards.png(cards.title_card(t.slug, t.name, "How this scam works"))


# --- Staff: the weekly note -------------------------------------------------------------------------------------

class DeskTrend(TrendText):
    scam_type = TypeName(read_only=True)

    class Meta:
        model = TrendSummary
        fields = ["id", "scam_type", "week", "text", "approved", "cases"]
        read_only_fields = ["week"]

    def validate_text(self, value):
        if personal_kinds(value):
            raise serializers.ValidationError("Take out names, numbers and addresses first.")
        return value


class DeskTrendsView(generics.ListAPIView):
    permission_classes = [Can("trends")]
    serializer_class = DeskTrend
    queryset = TrendSummary.objects.select_related("scam_type").order_by("approved", "-week")


class DeskTrendView(generics.UpdateAPIView):
    """Approving is the only way a weekly note becomes public."""
    permission_classes = [Can("trends")]
    serializer_class = DeskTrend
    http_method_names = ["patch"]
    queryset = TrendSummary.objects.select_related("scam_type")

    def perform_update(self, serializer):
        row = serializer.save()
        row.approved_by = self.request.user if row.approved else None
        row.save(update_fields=["approved_by"])
        audit(self.request.user, "approved weekly note" if row.approved else "edited weekly note", row)
