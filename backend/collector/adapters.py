"""One small reader per kind of source. Each returns a list of `Raw` and knows nothing about the rest."""
import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from hashlib import sha256
from html import unescape
from urllib.parse import urlencode, urljoin

from defusedxml import ElementTree
from defusedxml.common import DefusedXmlException
from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

from core.fetcher import FetchError, fetch

from . import quota, robots


class SourceError(Exception):
    """Shown to staff as it is."""


class NotConnected(Exception):
    pass


@dataclass
class Raw:
    title: str
    url: str
    published_at: datetime | None = None
    hint: str = ""  # the publisher's own description. Read for scoring, never stored or shown.
    thumbnail_url: str = ""
    kind: str = "news"
    external_id: str = ""
    channel: str = ""


def clean(text, limit=400):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", unescape(text or "")))).strip()[:limit]


def when(text):
    text = (text or "").strip()
    if not text:
        return None
    value = None
    for read in (parsedate_to_datetime, lambda t: datetime.fromisoformat(t.replace("Z", "+00:00")),
                 lambda t: datetime.strptime(t, "%B %d, %Y | %I:%M%p"), lambda t: datetime.strptime(t, "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC)):
        try:
            value = read(text)
            break
        except (ValueError, TypeError, IndexError):
            continue
    if value is None:
        return None
    if timezone.is_naive(value):
        value = timezone.make_aware(value)
    return min(value, timezone.now())


def get(url, max_bytes=4 * 1024 * 1024, headers=None, timeout=25):
    if not robots.allowed(url):
        raise SourceError("robots.txt does not allow this address.")
    robots.wait_turn(url)
    for attempt in (1, 2):  # one more try: news sites are often slow for a moment
        try:
            page = fetch(url, timeout=timeout, max_bytes=max_bytes, headers=headers)
            break
        except FetchError as e:
            if attempt == 2 or e.kind == "blocked":
                raise SourceError(f"No answer ({e.kind}).") from e
    if page.status != 200:
        raise SourceError(f"The site answered {page.status}.")
    if page.truncated:
        raise SourceError("The file is larger than we accept.")
    return page


def _tree(page):
    try:
        return ElementTree.fromstring(page.body.strip())
    except (ElementTree.ParseError, DefusedXmlException, ValueError) as e:
        raise SourceError("The feed is not readable XML.") from e


def _local(tag):
    return tag.rpartition("}")[2].lower() if isinstance(tag, str) else ""


def _child(node, *names):
    for c in node:
        if _local(c.tag) in names and (c.text or c.get("href")):
            return (c.text or c.get("href")).strip()
    return ""


def read_rss(source):
    page = get(source.address)
    out = []
    for node in _tree(page).iter():
        if _local(node.tag) not in {"item", "entry"}:
            continue
        out.append(Raw(title=clean(_child(node, "title")), url=urljoin(page.url, _child(node, "link", "guid")),
                       published_at=when(_child(node, "pubdate", "published", "updated", "date")), hint=clean(_child(node, "description", "summary"), 1200)))
    return out


def read_news_sitemap(source):
    page = get(source.address)
    root = _tree(page)
    if _local(root.tag) == "sitemapindex":
        first = next((_child(n, "loc") for n in root if _child(n, "loc")), "")
        if not first:
            raise SourceError("The sitemap index is empty.")
        page = get(urljoin(page.url, first))
        root = _tree(page)
    out = []
    for node in root:
        news = next((c for c in node if _local(c.tag) == "news"), None)
        if news is not None:
            out.append(Raw(title=clean(_child(news, "title")), url=urljoin(page.url, _child(node, "loc")), published_at=when(_child(news, "publication_date")),
                           hint=clean(_child(news, "keywords"), 600)))
    return out


def read_gdelt(source):
    query = urlencode({"query": source.address, "mode": "artlist", "format": "json", "maxrecords": 75, "timespan": "1d", "sort": "datedesc"})
    page = get("https://api.gdeltproject.org/api/v2/doc/doc?" + query)
    try:
        rows = json.loads(page.text or "{}").get("articles", [])
    except ValueError as e:
        raise SourceError("GDELT sent an unreadable answer: " + clean(page.text, 120)) from e
    return [Raw(title=clean(r.get("title")), url=r.get("url", ""), published_at=when(r.get("seendate"))) for r in rows]


# --- YouTube Data API ------------------------------------------------------------------------------------------

def youtube(method, service="youtube", **params):
    if not settings.YOUTUBE_API_KEY:
        raise NotConnected("Add YOUTUBE_API_KEY to connect YouTube.")
    quota.spend(service)
    url = f"https://www.googleapis.com/youtube/v3/{method}?{urlencode(params)}"
    try:
        page = fetch(url, timeout=15, max_bytes=2 * 1024 * 1024, headers={"X-Goog-Api-Key": settings.YOUTUBE_API_KEY, "Accept": "application/json"})
        data = json.loads(page.text)
    except FetchError as e:
        raise SourceError(f"YouTube did not answer ({e.kind}).") from e
    except ValueError as e:
        raise SourceError("YouTube sent an unreadable answer.") from e
    if page.status != 200:
        error = data.get("error", {})
        reason = next((x.get("reason", "") for x in error.get("errors", [])), "")
        if reason in {"quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"}:
            quota.exhausted(service)
            raise quota.QuotaExceeded("YouTube says today's quota is used up.")
        raise SourceError(f"YouTube answered {page.status} {reason}".strip())
    return data


def _video(snippet, video_id):
    thumbs = snippet.get("thumbnails", {})
    return Raw(title=clean(snippet.get("title")), url=f"https://www.youtube.com/watch?v={video_id}", published_at=when(snippet.get("publishedAt")),
               hint=clean(snippet.get("description"), 1200), kind="video", external_id=video_id,
               thumbnail_url=(thumbs.get("medium") or thumbs.get("default") or {}).get("url", ""),
               channel=clean(snippet.get("videoOwnerChannelTitle") or snippet.get("channelTitle"), 120))


def read_youtube_channel(source):
    """Channel, then its uploads list: 2 units, against one of only 100 daily searches."""
    uploads = cache.get(f"yt-uploads:{source.pk}:{source.address}")
    if not uploads:
        who = {"id": source.channel_id} if source.channel_id else {"forHandle": source.address}
        found = youtube("channels", part="id,contentDetails", **who).get("items") or []
        if not found:
            raise SourceError(f"YouTube knows no channel called {source.address}.")
        uploads = found[0]["contentDetails"]["relatedPlaylists"]["uploads"]
        if source.channel_id != found[0]["id"]:
            source.channel_id = found[0]["id"]
            source.save(update_fields=["channel_id"])
        cache.set(f"yt-uploads:{source.pk}:{source.address}", uploads, 86400)
    rows = youtube("playlistItems", part="snippet", playlistId=uploads, maxResults=50).get("items", [])
    return [_video(r["snippet"], r["snippet"]["resourceId"]["videoId"]) for r in rows]


def read_youtube_search(source):
    words = [w.strip() for w in source.address.split("|") if w.strip()]
    if not words:
        raise SourceError("Add search words, separated by |.")
    word = words[source.runs.count() % len(words)]  # one keyword a run, in turn
    since = (timezone.now() - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
    rows = youtube("search", "youtube-search", part="snippet", type="video", q=word, order="date", regionCode="BD", publishedAfter=since, maxResults=50,
                   videoEmbeddable="true").get("items", [])
    return [_video(r["snippet"], r["id"]["videoId"]) for r in rows if r.get("id", {}).get("videoId")]


# --- Facebook: only the doors Meta opens ------------------------------------------------------------------------

def graph(path, **params):
    if not settings.META_ACCESS_TOKEN:
        raise NotConnected("Add META_ACCESS_TOKEN to connect Meta.")
    try:
        page = fetch(f"https://graph.facebook.com/{path}?{urlencode(params)}", timeout=15, max_bytes=1024 * 1024,
                     headers={"Authorization": f"Bearer {settings.META_ACCESS_TOKEN}"})
        data = json.loads(page.text)
    except FetchError as e:
        raise SourceError(f"Meta did not answer ({e.kind}).") from e
    except ValueError as e:
        raise SourceError("Meta sent an unreadable answer.") from e
    if page.status != 200:
        raise SourceError("Meta refused: " + clean(data.get("error", {}).get("message"), 200))
    return data


def read_facebook_page(source):
    """Page Public Content Access. Off until Meta approves the app; there is no other way in and we do not look for one."""
    if not settings.META_PAGE_CONTENT_APPROVED:
        raise NotConnected("Needs Meta's approval for Page Public Content Access. Set META_PAGE_CONTENT_APPROVED once you have it.")
    rows = graph(f"{source.address.strip('/')}/feed", fields="message,permalink_url,created_time", limit=25).get("data", [])
    return [Raw(title=clean(r.get("message"), 160), url=r.get("permalink_url", ""), published_at=when(r.get("created_time")),
                hint=clean(r.get("message"), 1200), kind="post", channel=source.name) for r in rows if r.get("message")]


def oembed(url):
    """Meta's own embed code for one public post, kept for a day."""
    key = "oembed:" + sha256(url.encode()).hexdigest()
    html = cache.get(key)
    if html is None:
        kind = "oembed_video" if re.search(r"/(?:videos?|watch|reel)\b|fb\.watch", url) else "oembed_post"
        html = graph(kind, url=url, omitscript="false", maxwidth=500).get("html", "")
        cache.set(key, html, 86400)
    return html


READERS = {"rss": read_rss, "news_sitemap": read_news_sitemap, "gdelt": read_gdelt, "youtube_channel": read_youtube_channel,
           "youtube_search": read_youtube_search, "facebook_page": read_facebook_page}
