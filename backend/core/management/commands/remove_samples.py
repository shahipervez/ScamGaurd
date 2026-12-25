from django.core.management.base import BaseCommand

from core.seed import samples


class Command(BaseCommand):
    help = "Delete every fictional sample story and everything attached to it."

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS(f"Removed {samples.remove()} sample stories."))
