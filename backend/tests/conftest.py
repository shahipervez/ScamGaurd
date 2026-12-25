import pytest
from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APIClient

from accounts.models import User


@pytest.fixture(autouse=True)
def _isolated(settings, tmp_path):
    cache.clear()
    settings.MEDIA_ROOT = tmp_path / "media"
    settings.STORAGES = {**settings.STORAGES,
                         "default": {"BACKEND": "django.core.files.storage.FileSystemStorage",
                                     "OPTIONS": {"location": str(tmp_path / "media")}},
                         "private": {"BACKEND": "django.core.files.storage.FileSystemStorage",
                                     "OPTIONS": {"location": str(tmp_path / "private"), "base_url": None}}}
    # Tests never reach the internet or a real key.
    settings.LINK_CHECKS_ONLINE = False
    for key in ("YOUTUBE_API_KEY", "SAFE_BROWSING_API_KEY", "ANTHROPIC_API_KEY", "META_ACCESS_TOKEN",
                "TELEGRAM_BOT_TOKEN", "VAPID_PRIVATE_KEY", "CLAMAV_HOST"):
        setattr(settings, key, "")


@pytest.fixture
def seeded(db):
    call_command("seed", verbosity=0)


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def make_user(db):
    def make(username="rima", role="member"):
        return User.objects.create_user(username=username, password="a-long-password-1", role=role)
    return make


@pytest.fixture
def staff(make_user):
    def client(role="moderator"):
        c = APIClient()
        c.force_authenticate(make_user(f"{role}-user", role))
        return c
    return client
