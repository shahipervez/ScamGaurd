from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from scams.models import Case

from . import deliver
from .models import Alert, Subscription


def token_for(row):
    """The private link in every email. Rebuilt from the address, so it is never stored."""
    from core.crypto import keyed_hash
    return keyed_hash("subscription", f"{row.channel}:{row.address_key}")[:40]


def follows(row, *, scam_type, district, text):
    """Does this person want it? Nothing chosen means everything."""
    types, districts = {t.pk for t in row.scam_types.all()}, {d.pk for d in row.districts.all()}
    if not types and not districts and not row.keywords:
        return True
    low = text.lower()
    return (scam_type in types) or (district in districts) or any(k.lower() in low for k in row.keywords)


def manage_url(row):
    return f"{settings.PUBLIC_URL}/alerts/manage#{token_for(row)}"  # after the # so it never reaches a server log


def stop_url(row):
    return f"{settings.PUBLIC_URL}/api/v1/alerts/stop/?token={token_for(row)}"


@shared_task(ignore_result=True)
def check_receipts(waiting):
    """Half an hour after a push: forget phones that no longer have the app."""
    dead = deliver.app_receipts(list(waiting))
    Subscription.objects.filter(pk__in=[waiting[k] for k in dead]).delete()


@shared_task(ignore_result=True)
def deliver_alert(pk):
    alert = Alert.objects.select_related("scam_type", "district").get(pk=pk, status="sent")
    everyone = alert.scam_type is None and alert.district is None
    rows = [r for r in Subscription.objects.filter(confirmed=True, alerts=True).prefetch_related("scam_types", "districts")
            if (alert.urgent and everyone) or follows(r, scam_type=alert.scam_type_id, district=alert.district_id, text=f"{alert.title} {alert.body}")]
    path = f"/alerts#{alert.public_id}"
    counts = deliver.reach([r for r in rows if r.channel != "email"], alert.title, alert.body, path)
    if alert.urgent:  # other alerts wait for the weekly email
        for r in rows:
            if r.channel == "email":
                text = f"{alert.body}\n\n{settings.PUBLIC_URL}{path}\n\nChange or stop these emails: {manage_url(r)}"
                result = deliver.email(r.address, alert.title, text, stop_url(r))
                counts[f"email_{result}"] = counts.get(f"email_{result}", 0) + 1
    counts[f"telegram_{deliver.telegram(f'{alert.title}\n\n{alert.body}\n\n{settings.PUBLIC_URL}{path}')}"] = 1
    alert.delivery = counts
    alert.save(update_fields=["delivery"])


@shared_task(ignore_result=True)
def send_digests():
    """Once a week, and only when there is something this person follows."""
    now = timezone.now()
    for row in Subscription.objects.filter(channel="email", confirmed=True, alerts=True).prefetch_related("scam_types", "districts"):
        since = row.digest_at or max(row.created_at, now - timedelta(days=7))
        alerts = [a for a in Alert.objects.filter(status="sent", sent_at__gt=since).order_by("-sent_at")[:100]
                  if follows(row, scam_type=a.scam_type_id, district=a.district_id, text=f"{a.title} {a.body}")]
        cases = [c for c in Case.objects.filter(Q(published=True, hidden=False), created_at__gt=since).select_related("scam_type").order_by("-created_at")[:200]
                 if follows(row, scam_type=c.scam_type_id, district=c.district_id, text=c.title)]
        if not alerts and not cases:
            continue
        lines = ["This week from ScamGuard", ""]
        lines += [f"{a.title}\n{a.body}\n" for a in alerts[:5]]
        if cases:
            lines += ["In the news", ""] + [f"{c.title}\n{settings.PUBLIC_URL}/cases/{c.public_id}\n" for c in cases[:8]]
        lines += [f"Check anything before you pay: {settings.PUBLIC_URL}", f"Change or stop these emails: {manage_url(row)}"]
        if deliver.email(row.address, "New scams this week", "\n".join(lines), stop_url(row)) == "sent":
            row.digest_at = now
            row.save(update_fields=["digest_at"])
