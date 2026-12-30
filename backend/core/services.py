"""Every outside service, whether it is connected, and what works without it."""
from django.conf import settings

from deals import speech
from engage import deliver


def status():
    s = settings
    alerts = deliver.connected()
    rows = [
        ("YouTube", s.YOUTUBE_API_KEY, "YOUTUBE_API_KEY", "News collection. Pasted YouTube links still play."),
        ("Facebook post previews", s.META_ACCESS_TOKEN, "META_ACCESS_TOKEN", "Pasted links open on Facebook instead of showing here."),
        ("Facebook pages", s.META_ACCESS_TOKEN and s.META_PAGE_CONTENT_APPROVED, "META_PAGE_CONTENT_APPROVED", "People can paste links and send screenshots."),
        ("Claude", s.ANTHROPIC_API_KEY, "ANTHROPIC_API_KEY", "The checker's own rules and plain summaries."),
        ("Google Safe Browsing", s.SAFE_BROWSING_API_KEY, "SAFE_BROWSING_API_KEY", "Site age, lookalike and redirect checks."),
        ("Voice notes", speech.connected(), "VOICE_MODEL", "People type what they heard. Nothing is sent to another company either way."),
        ("ClamAV virus scan", s.CLAMAV_HOST, "CLAMAV_HOST", "Pictures are still rebuilt from pixels, which drops hidden code."),
        ("Web push", alerts["web"], "VAPID_PRIVATE_KEY", "Alerts still show on the site."),
        ("Telegram", alerts["telegram"], "TELEGRAM_BOT_TOKEN", "Alerts still show on the site."),
        ("Email", alerts["email"], "EMAIL_HOST", "Digests are written but not sent."),
    ]
    return [{"name": n, "connected": bool(on), "setting": key, "without": without} for n, on, key, without in rows]
