from django.contrib.postgres.indexes import GinIndex
from django.db import models
from django.utils import timezone

from core.models import public_id


class Source(models.Model):
    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=16, choices=[
        ("rss", "RSS feed"), ("news_sitemap", "News sitemap"), ("gdelt", "GDELT"),
        ("youtube_channel", "YouTube channel"), ("youtube_search", "YouTube search"),
        ("facebook_page", "Facebook page (needs Meta approval)"), ("manual", "Pasted links")])
    address = models.CharField(max_length=500, blank=True, help_text="Feed URL, channel handle, or search words.")
    channel_id = models.CharField(max_length=40, blank=True, help_text="Resolved through the YouTube API.")
    region = models.CharField(max_length=5, default="bd", choices=[("bd", "Bangladesh"), ("world", "World")])
    trusted = models.BooleanField(default=False, help_text="High-relevance items with no personal details publish themselves.")
    enabled = models.BooleanField(default=True)
    interval_minutes = models.PositiveIntegerField(default=60)
    daily_limit = models.PositiveIntegerField(default=48, help_text="Most runs allowed per day.")
    note = models.CharField(max_length=300, blank=True)
    last_run_at = models.DateTimeField(null=True, blank=True)
    last_ok_at = models.DateTimeField(null=True, blank=True)
    failures = models.PositiveIntegerField(default=0, help_text="In a row.")

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    @property
    def health(self):
        if not self.enabled:
            return "off"
        if not self.last_run_at:
            return "waiting"
        return "failing" if self.failures else "ok"

    def due(self):
        if not self.enabled or self.kind == "manual":
            return False
        now = timezone.now()
        today = self.runs.filter(started_at__date=timezone.localdate()).count()
        if today >= self.daily_limit:
            return False
        # Two minutes of slack, so an hourly source is not skipped when beat fires a few seconds early.
        return not self.last_run_at or (now - self.last_run_at).total_seconds() >= (self.interval_minutes - 2) * 60


class SourceRun(models.Model):
    source = models.ForeignKey(Source, on_delete=models.CASCADE, related_name="runs")
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=14, default="running", choices=[
        ("running", "Running"), ("ok", "OK"), ("failed", "Failed"), ("not_connected", "Not connected"),
        ("quota", "Quota used up")])
    fetched = models.PositiveIntegerField(default=0)
    irrelevant = models.PositiveIntegerField(default=0)
    duplicates = models.PositiveIntegerField(default=0)
    published = models.PositiveIntegerField(default=0)
    held = models.PositiveIntegerField(default=0)
    message = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["-started_at"]


class CollectedItem(models.Model):
    public_id = models.CharField(max_length=12, unique=True, default=public_id, editable=False)
    source = models.ForeignKey(Source, on_delete=models.CASCADE, related_name="items")
    kind = models.CharField(max_length=8, choices=[("news", "News"), ("video", "Video"), ("post", "Public post")])
    title = models.CharField(max_length=400)
    title_key = models.CharField(max_length=400)
    url = models.URLField(max_length=800)
    url_key = models.CharField(max_length=64, unique=True)
    external_id = models.CharField(max_length=40, blank=True, help_text="YouTube video ID.")
    channel_name = models.CharField(max_length=120, blank=True)
    summary = models.CharField(max_length=400, blank=True, help_text="Our own words. Never the article text.")
    thumbnail_url = models.URLField(max_length=800, blank=True)
    language = models.CharField(max_length=8, blank=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    relevance = models.FloatField(default=0)
    flags = models.JSONField(default=list, help_text="Why it was held.")
    scam_type = models.ForeignKey("scams.ScamType", null=True, blank=True, on_delete=models.SET_NULL,
                                  related_name="items")
    district = models.ForeignKey("core.District", null=True, blank=True, on_delete=models.SET_NULL)
    case = models.ForeignKey("scams.Case", null=True, blank=True, on_delete=models.SET_NULL, related_name="items")
    status = models.CharField(max_length=10, default="held", db_index=True, choices=[
        ("published", "Published"), ("held", "Held for review"), ("rejected", "Rejected")])
    hidden = models.BooleanField(default=False)
    fetched_at = models.DateTimeField(auto_now_add=True)
    refreshed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-published_at", "-id"]
        indexes = [GinIndex(fields=["title_key"], name="item_title_trgm", opclasses=["gin_trgm_ops"])]

    def __str__(self):
        return self.title


class SeenUrl(models.Model):
    """Links already judged irrelevant, so a second run does not score them again. Hashes only."""
    url_key = models.CharField(max_length=64, unique=True)
    seen_at = models.DateTimeField(auto_now_add=True, db_index=True)


class QuotaUsage(models.Model):
    service = models.CharField(max_length=30)
    day = models.DateField(help_text="Pacific time for YouTube, because that is when its quota resets.")
    used = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["service", "day"], name="one_quota_row_per_day")]
