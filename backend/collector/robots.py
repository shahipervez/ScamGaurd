"""robots.txt, read once a day per site."""
import time
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

from django.core.cache import cache

from core.fetcher import FetchError, fetch

AGENT = "ScamGuardBot"


def rules(url):
    parts = urlsplit(url)
    root = f"{parts.scheme}://{parts.netloc}"
    text = cache.get(f"robots:{root}")
    if text is None:
        try:
            page = fetch(f"{root}/robots.txt", timeout=8)
        except FetchError:
            text = ""  # no answer: treated as no rules, and the feed request itself will fail too
        else:
            text = page.text if page.status == 200 else ("User-agent: *\nDisallow: /" if page.status in (401, 403) else "")
        cache.set(f"robots:{root}", text, 86400)
    parser = RobotFileParser()
    parser.parse(text.splitlines())
    return parser


def allowed(url):
    parser = rules(url)
    return parser.can_fetch(AGENT, url)


def wait_turn(url):
    """Respect Crawl-delay between our own requests to one site."""
    host = urlsplit(url).netloc
    delay = min(float(rules(url).crawl_delay(AGENT) or 1), 30)
    last = cache.get(f"asked:{host}", 0)
    pause = last + delay - time.time()
    if pause > 0:
        time.sleep(pause)
    cache.set(f"asked:{host}", time.time(), 120)


