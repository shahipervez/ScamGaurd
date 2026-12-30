"""Link checks. The offline ones always run; the online ones share a short time budget and may say "not connected"."""
import base64
import hashlib
import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor, wait
from dataclasses import dataclass, field
from datetime import UTC, datetime
from urllib.parse import quote, unquote, urlsplit

from django.conf import settings
from django.core.cache import cache

from core.fetcher import FetchError, fetch
from core.privacy import defang
from core.text import facebook_page, normalise_url, registrable_domain

from .rules import Signal

log = logging.getLogger(__name__)
_pool = ThreadPoolExecutor(8, thread_name_prefix="link")
BUDGET = 5.0

# Name in the address -> (what people call it, its own domains). The Bangladeshi ones were opened and confirmed in December 2026.
BRANDS = {
    "bkash": ("bKash", {"bkash.com"}),
    "nagad": ("Nagad", {"nagad.com.bd"}),
    "dutchbangla": ("Dutch-Bangla Bank", {"dutchbanglabank.com"}),
    "upay": ("Upay", {"upaybd.com"}),
    "islamibank": ("Islami Bank", {"islamibankbd.com"}),
    "bracbank": ("BRAC Bank", {"bracbank.com"}),
    "citybank": ("City Bank", {"citybankplc.com", "thecitybank.com"}),
    "sonalibank": ("Sonali Bank", {"sonalibank.com.bd"}),
    "bangladeshbank": ("Bangladesh Bank", {"bb.org.bd", "bangladesh-bank.org"}),
    "grameenphone": ("Grameenphone", {"grameenphone.com"}),
    "banglalink": ("Banglalink", {"banglalink.net"}),
    "robi": ("Robi", {"robi.com.bd"}),
    "daraz": ("Daraz", {"daraz.com.bd", "daraz.com", "daraz.pk", "daraz.lk", "daraz.com.np"}),
    "pathao": ("Pathao", {"pathao.com"}),
    "steadfast": ("Steadfast Courier", {"steadfast.com.bd"}),
    "sundarban": ("Sundarban Courier", {"sundarban.com.bd", "sundarbancourierltd.com"}),
    "redx": ("RedX", {"redx.com.bd"}),
    "shohoz": ("Shohoz", {"shohoz.com"}),
    "facebook": ("Facebook", {"facebook.com", "fb.com", "fb.me", "messenger.com", "facebookmail.com", "fb.watch"}),
    "whatsapp": ("WhatsApp", {"whatsapp.com", "wa.me", "whatsapp.net"}),
    "telegram": ("Telegram", {"telegram.org", "telegram.me", "t.me"}),
    "google": ("Google", {"google.com", "google.com.bd", "goo.gl", "withgoogle.com", "googleapis.com", "googleusercontent.com"}),
    "youtube": ("YouTube", {"youtube.com", "youtu.be"}),
}
# Anyone can post on these, so "belongs to" would mislead.
PLATFORMS = {"facebook", "whatsapp", "telegram", "google", "youtube"}
OWN = {d for _, domains in BRANDS.values() for d in domains}
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "is.gd", "v.gd", "rb.gy", "shorturl.at", "t.ly", "ow.ly", "buff.ly",
              "rebrand.ly", "tiny.cc", "s.id", "bl.ink", "lnkd.in", "adf.ly", "shorte.st", "urlz.fr", "l.ead.me", "qr.ae", "surl.li"}
RISKY_TLDS = {"xyz", "top", "club", "icu", "vip", "buzz", "click", "link", "live", "shop", "online", "site", "store", "work", "win", "bid",
              "loan", "tk", "ml", "cf", "ga", "gq", "cfd", "sbs", "lol", "fun", "life"}

SWAPS = str.maketrans({"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "$": "s", "|": "l",
                       "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "к": "k", "і": "i", "ѕ": "s", "һ": "h", "ԁ": "d",
                       "ɡ": "g", "ν": "v", "ο": "o", "α": "a", "κ": "k", "ı": "i", "ḳ": "k", "ķ": "k", "ß": "b"})

TITLES = {
    "lookalike": ("The address imitates {brand}", "It is not {brand}'s own website. Copies like this are built to collect your PIN and codes."),
    "fake_form": ("The page asks for a PIN, password or code", "The page uses the name {brand}, but it is not on {brand}'s own website."),
    "safe_browsing": ("Google lists this address as dangerous", "Google Safe Browsing found harmful content there."),
    "new_domain": ("The website is only {days} days old", "Scam sites are thrown away and replaced often. Real companies keep theirs for years."),
    "young_domain": ("The website is less than six months old", "New is not proof of a scam, but look for other signs before you pay."),
    "app_download": ("The link downloads an app", "Apps from outside the official store can read your messages and codes."),
    "ip_address": ("The link uses bare numbers instead of a name", "Real companies use their name in the address."),
    "hidden_host": ("The link hides where it really goes", "Everything before the @ sign is ignored. The real address comes after it."),
    "brand_in_path": ("{brand}'s name is in the wrong part of the address", "Only the part just before the first slash tells you whose website it is."),
    "odd_letters": ("The address uses letters that look like others", "A foreign letter can pass for an English one."),
    "shortener": ("The link is shortened, so you cannot see where it goes", "Ask for the full address."),
    "cheap_ending": ("The address ends in .{tld}", "This ending is cheap and common in throwaway sites. On its own it proves nothing."),
    "no_https": ("The page is not encrypted", "Anything you type there can be read on the way."),
    "bad_certificate": ("The website's certificate has a problem", "Do not type anything private there. Some genuine sites have this problem too."),
    "gone": ("The website could not be opened", "Scam sites disappear quickly. It may also be a normal outage."),
}
WEIGHTS = {"lookalike": (62, True), "fake_form": (65, True), "safe_browsing": (100, True), "new_domain": (35, False), "young_domain": (18, False),
           "app_download": (42, True), "ip_address": (35, False), "hidden_host": (40, True), "brand_in_path": (30, False), "odd_letters": (30, False),
           "shortener": (14, False), "cheap_ending": (10, False), "no_https": (10, False), "bad_certificate": (12, False), "gone": (8, False)}


def signal(code, spans=(), **values):
    title, why = TITLES[code]
    weight, strong = WEIGHTS[code]
    return Signal(code, title.format(**values), why.format(**values), weight, strong, list(spans), group="link")


@dataclass
class Check:
    """One line under "What we checked"."""
    name: str
    state: str  # done, failed, not_connected, skipped
    note: str = ""


@dataclass
class LinkResult:
    signals: list = field(default_factory=list)
    checks: list = field(default_factory=list)
    facts: list = field(default_factory=list)
    final_url: str = ""


def _near(a, b):
    """True when one typing mistake apart: a letter added, dropped, changed or two swapped."""
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        diff = [i for i in range(len(a)) if a[i] != b[i]]
        return len(diff) == 1 or (len(diff) == 2 and diff[1] == diff[0] + 1 and a[diff[0]] == b[diff[1]] and a[diff[1]] == b[diff[0]])
    short, long = sorted((a, b), key=len)
    return any(long[:i] + long[i + 1:] == short for i in range(len(long)))


def _unicode_host(host):
    out = []
    for label in host.split("."):
        try:
            out.append(label.encode().decode("idna") if label.startswith("xn--") else label)
        except UnicodeError:
            out.append(label)
    return ".".join(out)


# Ordinary words one letter away from a brand.
ORDINARY = {"nagar", "nagas", "nagal", "nagat"}
# Only checked institutions can register under these.
RESTRICTED = re.compile(r"\.(?:gov|mil|edu|ac)(?:\.[a-z]{2})?$")


def imitated_brand(host):
    """The brand a host pretends to be, or None."""
    if registrable_domain(host) in OWN or RESTRICTED.search(host):
        return None
    shown = _unicode_host(host.lower())
    labels = shown.split(".")
    names = labels[:-1] if len(labels) > 1 else labels
    for raw in names:
        plain = raw.translate(SWAPS).replace("rn", "m").replace("vv", "w")
        tokens = {t for v in (raw, plain) for t in re.split(r"[-_]|(?<=\D)(?=\d)|(?<=\d)(?=\D)", v) if t}
        joined = {re.sub(r"[-_]", "", v) for v in (raw, plain)}
        for brand, (name, _) in BRANDS.items():
            if brand in tokens or brand in joined:
                return name
            if len(brand) >= 5 and any(brand in j for j in joined):
                return name
            if len(brand) >= 5 and any(len(t) >= 5 and t not in ORDINARY and _near(t, brand) for t in tokens | joined):
                return name
    return None


def owner_of(url):
    """(name, platform) when the address belongs to a company we know. On a platform anyone can post."""
    domain = registrable_domain(urlsplit(url).hostname or "")
    return next(((name, key in PLATFORMS) for key, (name, domains) in BRANDS.items() if domain in domains), (None, False))


def offline(url, raw="", spans=()):
    """Checks that need only the address itself."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    found = []
    brand = imitated_brand(host)
    if brand:
        found.append(signal("lookalike", spans, brand=brand))
    elif registrable_domain(host) not in OWN:
        tail = unquote(parts.path + "?" + parts.query).lower()
        for name, domains in BRANDS.values():
            if any(re.search(rf"(?<![\w-]){re.escape(d)}(?![\w-])", tail) for d in domains):
                found.append(signal("brand_in_path", spans, brand=name))
                break
    if re.fullmatch(r"[\d.]+|\[?[0-9a-f:]+\]?", host):
        found.append(signal("ip_address", spans))
    if "@" in urlsplit(raw if "://" in raw else f"http://{raw}").netloc:
        found.append(signal("hidden_host", spans))
    if "xn--" in host and not brand:
        found.append(signal("odd_letters", spans))
    if parts.path.lower().endswith((".apk", ".xapk", ".apks")):
        found.append(signal("app_download", spans))
    tld = host.rsplit(".", 1)[-1]
    if tld in RISKY_TLDS:
        found.append(signal("cheap_ending", spans, tld=tld))
    if registrable_domain(host) in SHORTENERS:
        found.append(signal("shortener", spans))
    return found


# --- domain age -------------------------------------------------------------------------------------------------

def domain_age(domain):
    """Days since the domain was registered, from the public RDAP service. None when it is not published."""
    key = f"rdap:{domain}"
    created = cache.get(key)
    if created is None:
        try:
            page = fetch(f"https://rdap.org/domain/{quote(domain)}", timeout=4, max_bytes=300_000, headers={"Accept": "application/rdap+json"})
            events = json.loads(page.body)["events"] if page.status == 200 else []
        except (ValueError, KeyError, TypeError):
            events = []
        created = next((e.get("eventDate", "") for e in events if e.get("eventAction") == "registration"), "")
        cache.set(key, created, 86400)
    try:
        when = datetime.fromisoformat(created.replace("Z", "+00:00"))
    except ValueError:
        return None
    return (datetime.now(UTC) - (when if when.tzinfo else when.replace(tzinfo=UTC))).days


# --- Google Safe Browsing v5 ------------------------------------------------------------------------------------

THREATS = {"MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"}


def url_expressions(url):
    """Host and path combinations Google asks clients to look up, most specific first."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    hosts = [host]
    if not re.fullmatch(r"[\d.]+", host):
        labels = host.split(".")
        hosts += [".".join(labels[-n:]) for n in range(min(5, len(labels) - 1), 1, -1)]
    path = parts.path or "/"
    paths = ([f"{path}?{parts.query}"] if parts.query else []) + [path, "/"]
    pieces = path.split("/")[1:-1]
    paths += ["/" + "/".join(pieces[:n]) + "/" for n in range(1, min(4, len(pieces) + 1))]
    return list(dict.fromkeys(h + p for h in hosts for p in paths))


def safe_browsing(url):
    """True when Google lists the address. Only 4-byte hash prefixes leave our server, never the link."""
    hashes = {hashlib.sha256(e.encode()).digest() for e in url_expressions(url)}
    prefixes = sorted({h[:4] for h in hashes})[:30]
    known, ask = [], []
    for p in prefixes:
        hit = cache.get(f"gsb:{p.hex()}")
        known += hit or []
        if hit is None:
            ask.append(p)
    if ask:
        query = "&".join("hashPrefixes=" + quote(base64.b64encode(p).decode(), safe="") for p in ask)
        page = fetch(f"https://safebrowsing.googleapis.com/v5/hashes:search?{query}&key={quote(settings.SAFE_BROWSING_API_KEY)}",
                     timeout=4, headers={"Accept": "application/json"})
        if page.status != 200:
            raise FetchError("connection", f"Safe Browsing answered {page.status}")
        data = json.loads(page.body or b"{}")
        seconds = max(60, int(float(str(data.get("cacheDuration", "300s")).rstrip("s") or 300)))
        fresh = {p: [] for p in ask}
        for row in data.get("fullHashes", []):
            full = base64.b64decode(row["fullHash"])
            kinds = {d.get("threatType") for d in row.get("fullHashDetails", []) if "CANARY" not in d.get("attributes", [])}
            if kinds & THREATS and full[:4] in fresh:
                fresh[full[:4]].append(full)
        for p, rows in fresh.items():
            cache.set(f"gsb:{p.hex()}", rows, seconds)
            known += rows
    return any(h in hashes for h in known)


# --- the page itself --------------------------------------------------------------------------------------------

FORM_RX = re.compile(r"<input[^>]+(?:type=[\"']?password|(?:name|id|placeholder)=[\"'][^\"']*(?:\bpin\b|otp|password|পিন|ওটিপি|cvv)[^\"']*[\"'])", re.I)


def _strip_query(url):
    """A query can hold a one-time token. Opening it could use the token up, so it is left out."""
    return url.split("?")[0]


def inspect(url, shortened):
    """Open the page once. Returns (final url, [codes with values])."""
    page = fetch(url if shortened else _strip_query(url), timeout=BUDGET - 0.5)
    final = normalise_url(page.url) or url
    found = []
    html = page.text
    host = urlsplit(final).hostname or ""
    if urlsplit(final).scheme == "http":
        found.append(("no_https", {}))
    if FORM_RX.search(html) and registrable_domain(host) not in OWN:
        plain = re.sub(r"<(script|style)\b.*?</\1>|<[^>]+>", " ", html, flags=re.S | re.I).lower()
        for key, (name, _) in BRANDS.items():
            if key not in PLATFORMS and re.search(rf"\b{key}\b|\b{re.escape(name.lower())}\b", plain):
                found.append(("fake_form", {"brand": name}))
                break
    if "attachment" in page.headers.get("content-disposition", "").lower() and ".apk" in page.headers["content-disposition"].lower() \
            or "android.package-archive" in page.headers.get("content-type", ""):
        found.append(("app_download", {}))
    return final, found


def check_link(url, raw="", spans=()) -> LinkResult:
    result = LinkResult(signals=offline(url, raw, spans), final_url=url)
    host = urlsplit(url).hostname or ""
    domain = registrable_domain(host)
    shown = defang(url)
    if facebook_page(url):
        result.checks.append(Check("Facebook page", "skipped", "We do not open Facebook pages. We only look for reports about them."))
        return result
    known, platform = owner_of(url)
    owner = None if platform else known
    if owner:
        result.facts.append(f"{shown} is {owner}'s own website.")
    if not settings.LINK_CHECKS_ONLINE:
        result.checks.append(Check("Opening the link", "skipped", "Online checks are turned off."))
        return result

    shortened = domain in SHORTENERS
    page_job = _pool.submit(inspect, url, shortened)
    final = url
    if shortened:  # the other checks need the real address first
        wait([page_job], timeout=BUDGET)
        if page_job.done() and not page_job.exception():
            final = page_job.result()[0]
            if registrable_domain(urlsplit(final).hostname or "") != domain:
                result.facts.append(f"The short link leads to {defang(final)}.")
                result.signals += offline(final, spans=spans)
                result.final_url = final
    target = registrable_domain(urlsplit(final).hostname or "")
    ip_host = re.fullmatch(r"[\d.]+", urlsplit(final).hostname or "")
    jobs = {"page": page_job}
    if not owner and target not in SHORTENERS and target not in OWN and not ip_host:
        jobs["age"] = _pool.submit(domain_age, target)
    if settings.SAFE_BROWSING_API_KEY:
        jobs["gsb"] = _pool.submit(safe_browsing, final)
    wait(jobs.values(), timeout=BUDGET)

    def take(name, label):
        job = jobs[name]
        try:
            if not job.done():
                raise FetchError("timeout")
            value = job.result()
            result.checks.append(Check(label, "done"))
            return value
        except FetchError as e:
            note = {"timeout": "It took too long.", "blocked": "The link points somewhere we do not open.", "dns": "The website does not exist.",
                    "certificate": "The certificate is not valid."}.get(e.kind, "It could not be reached.")
            result.checks.append(Check(label, "failed", note))
            return e.kind
        except Exception:
            log.exception("link check %s failed", name)
            result.checks.append(Check(label, "failed", "It could not be read."))
    page = take("page", "Opening the link")
    if isinstance(page, tuple):
        result.signals += [signal(code, spans, **values) for code, values in page[1]]
    elif page == "certificate":
        result.signals.append(signal("bad_certificate", spans))
    elif page == "dns":
        result.signals.append(signal("gone", spans))
    if "age" in jobs:
        days = take("age", "Age of the website")
        if isinstance(days, int):
            if days < 30:
                result.signals.append(signal("new_domain", spans, days=max(days, 0)))
            elif days < 180:
                result.signals.append(signal("young_domain", spans))
            elif days >= 730:
                result.facts.append(f"{defang(final)} was registered {days // 365} years ago. Old websites can still be misused.")
        elif days is None:
            result.checks[-1] = Check("Age of the website", "failed", "This website's age is not published.")
    if "gsb" in jobs:
        if take("gsb", "Google Safe Browsing") is True:
            result.signals.append(signal("safe_browsing", spans))
    else:
        result.checks.append(Check("Google Safe Browsing", "not_connected", "Not connected"))
    unique = {}
    for s in result.signals:
        unique.setdefault(s.code, s)
    result.signals = list(unique.values())
    return result
