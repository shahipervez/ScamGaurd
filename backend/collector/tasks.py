from datetime import timedelta

from celery import shared_task
from django.db.models import Q
from django.utils import timezone

from .adapters import NotConnected, SourceError, youtube
from .models import CollectedItem, Source, SourceRun
from .pipeline import KEEP_RUNNING, run
from .quota import QuotaExceeded


@shared_task(ignore_result=True, soft_time_limit=300)
def run_source(pk):
    source = Source.objects.filter(pk=pk).first()
    if source and not source.runs.filter(status="running", started_at__gt=timezone.now() - KEEP_RUNNING).exists():
        run(source)


@shared_task(ignore_result=True)
def collect_due():
    """Hourly. Each source is its own job, so a slow or broken one holds nothing up."""
    SourceRun.objects.filter(status="running", started_at__lt=timezone.now() - KEEP_RUNNING).update(
        status="failed", message="The run was cut off.", finished_at=timezone.now())
    for source in Source.objects.filter(enabled=True):
        if source.due():
            run_source.delay(source.pk)


@shared_task(ignore_result=True)
def refresh_youtube():
    """YouTube lets us keep its data for 30 days, then it must be refreshed or deleted."""
    now = timezone.now()
    videos = CollectedItem.objects.filter(kind="video").filter(~Q(external_id="")).exclude(source__kind="manual")  # a pasted link holds no API data
    old = list(videos.filter(refreshed_at__lt=now - timedelta(days=25)).order_by("refreshed_at")[:500])
    try:
        for i in range(0, len(old), 50):
            batch = old[i:i + 50]
            rows = {r["id"]: r for r in youtube("videos", part="snippet,status", id=",".join(v.external_id for v in batch), maxResults=50).get("items", [])}
            for item in batch:
                row = rows.get(item.external_id)
                if not row or row["status"].get("privacyStatus") != "public" or not row["status"].get("embeddable", True):
                    item.delete()
                    continue
                item.channel_name = row["snippet"].get("channelTitle", "")[:120]
                item.thumbnail_url = (row["snippet"].get("thumbnails", {}).get("medium") or {}).get("url", "")
                item.refreshed_at = now
                item.save(update_fields=["channel_name", "thumbnail_url", "refreshed_at"])
    except (NotConnected, QuotaExceeded, SourceError):
        pass  # whatever could not be refreshed is deleted below when its 30 days are over
    videos.filter(refreshed_at__lt=now - timedelta(days=30)).delete()
