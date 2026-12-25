"""Normalising and extracting identifiers from Bangla, Banglish and English text.

`Normalised` keeps a map back to the original characters, so a rule that matches the cleaned text can
still point at the exact words the person pasted.
"""
import re
import unicodedata
from dataclasses import dataclass
from urllib.parse import parse_qsl, urlencode, urlsplit

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
ZERO_WIDTH = {"\u200b", "\u200c", "\u200d", "\u2060", "\ufeff", "\u00ad"}


@dataclass
class Normalised:
    text: str
    index: list  # index[i] = position in the original of normalised character i
    original: str

    def span(self, start, end):
        """Map a normalised span to (start, end) in the original."""
        if start >= end:
            return (0, 0)
        return self.index[start], self.index[end - 1] + 1


def normalise(original: str) -> Normalised:
    out, index = [], []
    space = False
    for i, ch in enumerate(original):
        if ch in ZERO_WIDTH:
            continue
        for c in unicodedata.normalize("NFKC", ch).translate(BN_DIGITS).lower():
            if c.isspace():
                if space:
                    continue
                space, c = True, " "
            else:
                space = False
            out.append(c)
            index.append(i)
    return Normalised("".join(out), index, original)


def to_ascii_digits(value: str) -> str:
    return unicodedata.normalize("NFKC", value or "").translate(BN_DIGITS)


# 01XXXXXXXXX, 8801..., +880 1..., with spaces, dots or dashes between digits.
PHONE_RX = re.compile(r"(?<![\d.])(?:\+?\s?8\s?8[\s.-]{0,2})?0[\s.-]{0,2}1[\s.-]?[3-9](?:[\s.-]{0,2}\d){8}(?!\d)"
                      r"|(?<![\d.])\+?88[\s.-]{0,2}1[3-9](?:[\s.-]{0,2}\d){8}(?!\d)")
_TLD = (r"(?:com|net|org|info|xyz|top|club|shop|store|online|site|live|click|link|icu|vip|app|dev|io|co|me|ly|gg|tk|ml"
        r"|cf|ga|gq|buzz|work|win|bid|loan|life|world|today|fun|pro|biz|bd|in|uk|us|ru|cn|cc|tv|sbs|cfd|lol|gov|edu)")
URL_RX = re.compile(r"(?:https?://|www\.)[^\s<>\"'“”]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+" + _TLD + r"(?![\w-])(?:/[^\s<>\"'“”]*)?",
                    re.I)
TRAILING = ".,;:!?)]}'\"।’”"
TRACKING = re.compile(r"^(utm_|fbclid$|gclid$|igsh|mc_|ref$|ref_src$|_ga)", re.I)


def normalise_phone(value: str) -> str | None:
    digits = re.sub(r"\D", "", to_ascii_digits(value))
    if digits.startswith("00880"):
        digits = digits[2:]
    if digits.startswith("880"):
        digits = digits[2:]
    elif digits.startswith("88") and len(digits) == 13:
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith("1"):
        digits = "0" + digits
    return digits if re.fullmatch(r"01[3-9]\d{8}", digits) else None


def normalise_url(value: str) -> str | None:
    raw = (value or "").strip().strip("<>").rstrip(TRAILING)
    if not raw:
        return None
    if "://" not in raw:
        raw = "http://" + raw
    try:
        parts = urlsplit(raw)
        host = (parts.hostname or "").rstrip(".")
        host = host.encode("idna").decode().lower()
        port = parts.port
    except (ValueError, UnicodeError):
        return None
    if parts.scheme not in {"http", "https"} or "." not in host:
        return None
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query) if not TRACKING.match(k)])
    netloc = host if port in (None, 80, 443) else f"{host}:{port}"
    path = parts.path.rstrip("/")
    return f"{parts.scheme}://{netloc}{path}" + (f"?{query}" if query else "")


SECOND_LEVEL = {"com", "gov", "org", "net", "edu", "co", "ac", "mil", "info"}


def registrable_domain(host: str) -> str:
    parts = host.lower().split(".")
    if len(parts) >= 3 and len(parts[-1]) == 2 and parts[-2] in SECOND_LEVEL:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


FB_HOSTS = {"facebook.com", "fb.com", "fb.me", "fb.watch"}


def facebook_page(url: str) -> str | None:
    """The stable part of a Facebook page address, or None for posts, groups and other sites."""
    parts = urlsplit(url)
    if registrable_domain(parts.hostname or "") not in FB_HOSTS:
        return None
    if parts.path == "/profile.php":
        pid = dict(parse_qsl(parts.query)).get("id")
        return f"facebook.com/profile.php?id={pid}" if pid else None
    first = parts.path.strip("/").split("/")[0].lower()
    if not first or first in {"groups", "watch", "share", "story.php", "permalink.php", "photo", "photo.php", "reel",
                              "events", "marketplace", "login", "login.php", "help", "l.php", "sharer"}:
        return None
    return f"facebook.com/{first}"


def extract(original: str):
    """Return [(kind, normalised value, start, end)] with positions in the original text."""
    n = normalise(original)
    found, taken = [], []
    for m in URL_RX.finditer(n.text):
        raw = m.group().rstrip(TRAILING)
        if not raw:
            continue
        s, e = n.span(m.start(), m.start() + len(raw))
        url = normalise_url(original[s:e])
        if url:
            taken.append((m.start(), m.end()))
            page = facebook_page(url)
            found.append(("facebook" if page else "link", page or url, s, e))
    for m in PHONE_RX.finditer(n.text):
        if any(a <= m.start() < b for a, b in taken):
            continue
        phone = normalise_phone(m.group())
        if phone:
            found.append(("phone", phone, *n.span(m.start(), m.end())))
    return sorted(found, key=lambda f: f[2])


def language_of(text: str) -> str:
    """bn, banglish or en."""
    bn = sum("\u0980" <= c <= "\u09ff" for c in text)
    latin = sum(c.isascii() and c.isalpha() for c in text)
    if bn > latin * 0.4 and bn:
        return "bn"
    words = set(re.findall(r"[a-z]+", text.lower()))
    markers = {"apnar", "apni", "ami", "amar", "taka", "korun", "koren", "hobe", "jabe", "din", "den", "bondho", "ache",
               "kore", "theke", "vai", "bhai", "nai", "ekhon", "ekhoni", "pathan", "bolen", "diye", "korte", "jonno",
               "holo", "hoyeche", "kono", "ei", "ta", "na", "ki", "tk"}
    return "banglish" if len(words & markers) >= 2 else "en"


def title_key(title: str) -> str:
    return re.sub(r"[^\w\u0980-\u09ff]+", " ", normalise(title or "").text).strip()
