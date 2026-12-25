"""Encryption at rest and keyed lookup hashes."""
import hashlib
import hmac
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from django.conf import settings
from django.db import models


@lru_cache
def _fernet(keys):
    return MultiFernet([Fernet(k.strip().encode()) for k in keys])


def fernet():
    return _fernet(tuple(settings.FIELD_ENCRYPTION_KEYS))


def encrypt_bytes(data: bytes) -> bytes:
    return fernet().encrypt(data)


def decrypt_bytes(data: bytes) -> bytes:
    return fernet().decrypt(bytes(data))


def keyed_hash(purpose: str, value: str) -> str:
    """HMAC, so a leaked table of 11-digit numbers cannot be reversed by trying them all."""
    return hmac.new(settings.LOOKUP_HMAC_KEY.encode(), f"{purpose}:{value}".encode(), hashlib.sha256).hexdigest()


class EncryptedTextField(models.TextField):
    """Stores Fernet tokens. Cannot be filtered on; use a keyed hash column for lookup."""

    def get_prep_value(self, value):
        if value in (None, ""):
            return value
        return fernet().encrypt(str(value).encode()).decode()

    def from_db_value(self, value, expression, connection):
        if value in (None, ""):
            return value
        try:
            return fernet().decrypt(value.encode()).decode()
        except InvalidToken:
            return "[cannot decrypt: check FIELD_ENCRYPTION_KEYS]"
