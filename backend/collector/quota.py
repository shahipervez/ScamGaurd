"""Counts API calls, so a free quota is never overrun."""
from datetime import datetime
from zoneinfo import ZoneInfo

from django.db.models import F

from .models import QuotaUsage

# Google's published free allowance per day; we stop at 90% so a person can still use "Run now".
LIMITS = {"youtube": 10_000, "youtube-search": 100}
STOP_AT = 0.9


class QuotaExceeded(Exception):
    pass


def today():
    return datetime.now(ZoneInfo("America/Los_Angeles")).date()  # when YouTube's quota resets


def used(service):
    row = QuotaUsage.objects.filter(service=service, day=today()).first()
    return row.used if row else 0


def spend(service, units=1):
    QuotaUsage.objects.get_or_create(service=service, day=today())
    done = QuotaUsage.objects.filter(service=service, day=today(), used__lte=LIMITS[service] * STOP_AT - units).update(used=F("used") + units)
    if not done:
        raise QuotaExceeded(f"{service}: today's allowance is used up. It resets at midnight Pacific time.")


def exhausted(service):
    """The service itself says we are over."""
    QuotaUsage.objects.update_or_create(service=service, day=today(), defaults={"used": LIMITS[service]})
