from concurrent.futures import ThreadPoolExecutor

from django.core.management.base import BaseCommand
from django.db import close_old_connections, connection

from collector.models import Source
from collector.pipeline import run


class Command(BaseCommand):
    help = "Run every enabled source once now, without Celery."

    def add_arguments(self, parser):
        parser.add_argument("slugs", nargs="*", help="Only these sources.")

    def handle(self, *args, slugs, **options):
        rows = Source.objects.filter(slug__in=slugs) if slugs else Source.objects.filter(enabled=True).exclude(kind="manual")

        def one(source):
            close_old_connections()
            try:
                return source, run(source)
            finally:
                connection.close()
        with ThreadPoolExecutor(4) as pool:
            done = list(pool.map(one, rows))
        self.stdout.write(f"{'Source':<30}{'Status':<15}{'Found':>6}{'New':>6}{'Held':>6}{'Same':>6}{'Other':>7}")
        for source, r in done:
            self.stdout.write(f"{source.slug:<30}{r.status:<15}{r.fetched:>6}{r.published:>6}{r.held:>6}{r.duplicates:>6}{r.irrelevant:>7}  {r.message[:70]}")
