"""Ways out: email, web push, phone push and Telegram. Each says when it is not connected, and none of them raises."""
import json
import logging
from urllib.parse import urlsplit

import requests
from django.conf import settings
from django.core.mail import EmailMessage

log = logging.getLogger(__name__)
# A browser gives us the address to post to, so only the real push services are allowed. Anything else could be our own network.
PUSH_HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", ".notify.windows.com", ".push.apple.com")
EXPO = "https://exp.host/--/api/v2/push"


def push_contact():
    """Push services want a way to reach the sender: a mailto: address, or the site itself when it runs on https."""
    if "@" in settings.VAPID_CONTACT:
        return f"mailto:{settings.VAPID_CONTACT.removeprefix('mailto:')}"
    return settings.PUBLIC_URL if settings.PUBLIC_URL.startswith("https://") else ""


def connected():
    return {"email": bool(settings.EMAIL_HOST), "web": bool(settings.VAPID_PRIVATE_KEY and settings.VAPID_PUBLIC_KEY and push_contact()),
            "telegram": bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHANNEL_ID)}


def push_host_ok(endpoint):
    try:
        u = urlsplit(endpoint)
        port = u.port
    except ValueError:
        return False
    host = u.hostname or ""
    return u.scheme == "https" and port in (None, 443) and "@" not in u.netloc and any(
        host == h or (h.startswith(".") and host.endswith(h)) for h in PUSH_HOSTS)


def email(to, subject, text, stop_url=""):
    if not connected()["email"]:
        return "not_connected"
    headers = {"List-Unsubscribe": f"<{stop_url}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"} if stop_url else {}
    try:
        EmailMessage(subject, text, to=[to], headers=headers).send()
        return "sent"
    except OSError as e:  # smtplib errors are OSErrors
        log.warning("Email not sent: %s", type(e).__name__)
        return "failed"


def web_push(address, title, text, path):
    """"gone" means the person switched it off in their browser, so the address should be deleted."""
    from py_vapid import VapidException
    from pywebpush import WebPushException, webpush
    if not connected()["web"]:
        return "not_connected"
    info = json.loads(address)
    if not push_host_ok(info.get("endpoint", "")):
        return "gone"
    try:
        webpush(info, json.dumps({"title": title, "body": text, "url": path}), vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": push_contact()}, ttl=86400, timeout=10)
        return "sent"
    except WebPushException as e:
        return "gone" if e.response is not None and e.response.status_code in (404, 410) else "failed"
    except (requests.RequestException, ValueError, VapidException) as e:
        log.warning("Web push not sent: %s", type(e).__name__)
        return "failed"


def app_push(tokens, title, text, path):
    """Returns ({token: result}, {receipt id: token}). Expo needs no key; the phone app must be built with a push project."""
    out, receipts = {}, {}
    for i in range(0, len(tokens), 100):
        batch = tokens[i:i + 100]
        try:
            r = requests.post(f"{EXPO}/send", json=[{"to": t, "title": title, "body": text, "data": {"url": path}} for t in batch], timeout=15)
            r.raise_for_status()
            tickets = r.json()["data"]
        except (requests.RequestException, ValueError, KeyError):
            out.update(dict.fromkeys(batch, "failed"))
            continue
        for token, ticket in zip(batch, tickets, strict=False):
            gone = (ticket.get("details") or {}).get("error") == "DeviceNotRegistered"
            out[token] = "sent" if ticket.get("status") == "ok" else "gone" if gone else "failed"
            if ticket.get("id"):
                receipts[ticket["id"]] = token
    return out, receipts


def app_receipts(ids):
    """Expo learns only later that an app was removed. Returns the ids of dead phones."""
    dead = []
    for i in range(0, len(ids), 1000):
        try:
            r = requests.post(f"{EXPO}/getReceipts", json={"ids": ids[i:i + 1000]}, timeout=15)
            r.raise_for_status()
            answers = r.json()["data"]
        except (requests.RequestException, ValueError, KeyError):
            continue
        dead += [k for k, v in answers.items() if (v.get("details") or {}).get("error") == "DeviceNotRegistered"]
    return dead


def telegram(text):
    if not connected()["telegram"]:
        return "not_connected"
    try:
        r = requests.post(f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage", timeout=15,
                          json={"chat_id": settings.TELEGRAM_CHANNEL_ID, "text": text, "link_preview_options": {"is_disabled": True}})
        return "sent" if r.ok else "failed"
    except requests.RequestException:  # never log it: the address holds the bot's key
        return "failed"


def reach(devices, title, text, path):
    """Push to web and app subscriptions, delete dead ones, and count what happened."""
    counts, apps = {}, {}

    def note(row, result):
        counts[f"{row.channel}_{result}"] = counts.get(f"{row.channel}_{result}", 0) + 1
        if result == "gone":
            row.delete()
    for row in devices:
        if row.channel == "app":
            apps[row.address] = row
        elif row.channel == "web":
            note(row, web_push(row.address, title, text, path))
    if apps:
        from .tasks import check_receipts
        results, receipts = app_push(list(apps), title, text, path)
        waiting = {ticket: apps[token].pk for ticket, token in receipts.items()}
        for token, result in results.items():
            note(apps[token], result)
        if waiting:
            check_receipts.apply_async((waiting,), countdown=1800)
    return counts
