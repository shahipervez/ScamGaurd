import json
from datetime import UTC, datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from collector.models import CollectedItem, Source
from collector.pipeline import url_key
from core.models import District
from core.text import language_of, title_key
from scams.models import ScamType

FILE = Path(settings.BASE_DIR) / "core/seed/archive.json"


class Command(BaseCommand):
    help = "Add the videos and Facebook posts we looked up and read by hand. Safe to run again: what staff changed or hid stays as it is."

    def handle(self, *args, **options):
        source, _ = Source.objects.get_or_create(slug="video-archive", defaults={"name": "Videos and posts we looked up", "kind": "manual"})
        types, places = {t.slug: t for t in ScamType.objects.all()}, {d.slug: d for d in District.objects.all()}
        data, new = json.loads(FILE.read_text(encoding="utf-8")), 0
        rows = [("video", f"https://www.youtube.com/watch?v={r['id']}", r["channel"], r) for r in data["videos"]]
        rows += [("post", r["url"], r["page"], r) for r in data["posts"]]
        for kind, url, name, r in rows:
            scam = types[r["type"]] if r["type"] else None
            _, made = CollectedItem.objects.get_or_create(url_key=url_key(url), defaults=dict(
                source=source, kind=kind, title=r["title"], title_key=title_key(r["title"]), url=url, external_id=r.get("id", ""), channel_name=name[:120],
                thumbnail_url=f"https://i.ytimg.com/vi/{r['id']}/hqdefault.jpg" if kind == "video" else "", language=language_of(r["title"]),
                summary=scam.summary[:400] if scam else "", scam_type=scam, district=places[r["district"]] if r["district"] else None,
                published_at=datetime.fromisoformat(r["date"]).replace(hour=6, tzinfo=UTC) if r["date"] else None, relevance=1, status="published"))
            new += made
        self.stdout.write(self.style.SUCCESS(f"{new} added, {len(rows) - new} already here."))
