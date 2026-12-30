from django.conf import settings
from django.core.management.base import BaseCommand

from config.celery import app


class Command(BaseCommand):
    help = "Run one scheduled job now. For hosts that start jobs themselves instead of running Celery beat."

    def add_arguments(self, parser):
        parser.add_argument("job", choices=sorted(settings.CELERY_BEAT_SCHEDULE))

    def handle(self, *args, job, **options):
        app.loader.import_default_modules()
        app.tasks[settings.CELERY_BEAT_SCHEDULE[job]["task"]].apply(throw=True)
        self.stdout.write(f"{job}: done")
