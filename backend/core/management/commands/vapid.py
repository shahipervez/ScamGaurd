"""Make a key pair for web push. Free, and made on this computer: python manage.py vapid"""
import base64

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Print a new VAPID key pair for .env"

    def handle(self, **options):
        key = ec.generate_private_key(ec.SECP256R1())

        def text(raw):
            return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
        self.stdout.write(f"VAPID_PUBLIC_KEY={text(key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint))}")
        self.stdout.write(f"VAPID_PRIVATE_KEY={text(key.private_numbers().private_value.to_bytes(32, 'big'))}")
