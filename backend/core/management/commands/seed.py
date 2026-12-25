from datetime import date

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.text import slugify

from collector.models import Source
from core.models import District, SiteSetting
from core.seed import learning, places, samples
from core.seed.scam_types import SCAM_TYPES
from engage.models import Lesson, SimulatorScenario
from scams.models import EmergencyContact, OfficialStat, ScamType


class Command(BaseCommand):
    help = "Create districts, scam types, contacts, sources and lessons. Safe to run again: it never overwrites edits."

    def add_arguments(self, parser):
        parser.add_argument("--samples", action="store_true", help="Also add fictional stories, labelled Sample.")

    @transaction.atomic
    def handle(self, *args, samples=False, **options):
        for line in places.DISTRICTS:
            name, bn, division, lat, lon = line.split("|")
            District.objects.get_or_create(slug=slugify(name.replace("'", "")), defaults=dict(
                name=name, name_bn=bn, division=division, lat=float(lat), lon=float(lon)))
        for i, data in enumerate(SCAM_TYPES):
            ScamType.objects.get_or_create(slug=data["slug"], defaults={**data, "order": i})
        for i, (name, bn, number, group, purpose, purpose_bn, method, url, checked) in enumerate(places.CONTACTS):
            EmergencyContact.objects.get_or_create(number=number, defaults=dict(
                name=name, name_bn=bn, group=group, purpose=purpose, purpose_bn=purpose_bn, payment_method=method, source_url=url, order=i,
                checked_at=date.fromisoformat(checked) if checked else None))
        for label, value, period, publisher, url, dated in places.OFFICIAL:
            OfficialStat.objects.get_or_create(label=label, period=period, defaults=dict(
                value=value, publisher=publisher, source_url=url, source_date=date.fromisoformat(dated), published=True))
        for slug, name, kind, address, region, trusted, enabled, interval, note in places.SOURCES:
            Source.objects.get_or_create(slug=slug, defaults=dict(
                name=name, kind=kind, address=address, region=region, trusted=trusted, enabled=enabled,
                interval_minutes=interval, note=note))
        SiteSetting.load()
        self.seed_learning()
        if samples:
            self.seed_samples()
        self.stdout.write(self.style.SUCCESS(
            f"{District.objects.count()} districts, {ScamType.objects.count()} scam types, "
            f"{Source.objects.count()} sources, {EmergencyContact.objects.count()} contacts."))

    def seed_learning(self):
        types = {t.slug: t for t in ScamType.objects.all()}
        for i, (slug, title, intro, channel, name, kind, nodes) in enumerate(learning.SCENARIOS):
            SimulatorScenario.objects.get_or_create(slug=slug, defaults=dict(
                title=title, intro=intro, channel=channel, contact_name=name, scam_type=types.get(kind), nodes=nodes, order=i))
        for i, (slug, title, intro, _, body, quiz) in enumerate(learning.LESSONS):
            Lesson.objects.get_or_create(slug=slug, defaults=dict(title=title, intro=intro, body=body, quiz=quiz, order=i))

    def seed_samples(self):
        samples.create()
