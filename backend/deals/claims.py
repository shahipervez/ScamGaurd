"""What a deal promises: price, fees, delivery, warranty, returns, who gets paid. In Bangla, Banglish and English.

No AI, no network, no storage. Every claim keeps the exact words it came from, so a person can check it.
A claim we cannot read is left out. It is never guessed.
"""
import re
import unicodedata
from dataclasses import asdict, dataclass

from core.text import extract, normalise, registrable_domain

PIECES = ["listing", "chat", "voice", "invoice", "payment", "qr"]
FIELDS = ["price", "delivery_fee", "advance", "extra_fee", "total", "pay_when", "delivery_time", "warranty", "returns", "storage", "condition", "original",
          "colour", "size", "model", "shop", "wallet", "account_type", "payee", "link"]


def _rx(pattern):
    return re.compile(unicodedata.normalize("NFKC", pattern))


@dataclass
class Claim:
    field: str
    value: object  # comparable: a number, or a lower-case word
    shown: str
    piece: str
    quote: str = ""
    speaker: str = ""
    when: str = ""
    order: int = 0

    def data(self):
        return {**asdict(self), "value": str(self.value)}


@dataclass
class Turn:
    text: str
    speaker: str = ""
    when: str = ""


# --- who said what ----------------------------------------------------------------------------------------------

# WhatsApp exports: "31/12/26, 9:10 pm - Shop: text" and "[31/12/2026, 21:10:04] Shop: text"
EXPORT = re.compile(r"^\W{0,2}\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2})(?::\d{2})?\s?([ap]\.?m\.?)?\]?\s*(?:[-–]\s*)?([^:]{1,40}):\s(.*)$", re.I)
NAMED = re.compile(r"^\s*([^\W\d_][^:\n]{0,28}?)\s*:\s+(\S.*)$")
LABELS = {"price", "dam", "daam", "delivery", "warranty", "guarantee", "return", "refund", "total", "advance", "phone", "mobile", "number", "bkash", "nagad", "rocket", "size",
          "colour", "color", "model", "storage", "ram", "name", "shop", "page", "store", "seller name", "address", "note", "offer", "http", "https", "account", "account name", "amount", "product",
          "item", "condition", "payment", "link", "billed by", "merchant", "business", "invoice", "order", "date", "courier", "দাম", "মূল্য", "ডেলিভারি", "ওয়ারেন্টি", "ফেরত", "মোট", "অগ্রিম",
          "ফোন", "মোবাইল", "নম্বর", "নাম", "দোকান", "পেজ", "ঠিকানা", "সাইজ", "রং", "কালার", "পণ্য", "বিকাশ", "নগদ", "পেমেন্ট", "delivery charge", "delivery fee", "delivery time"}
LABELS = {unicodedata.normalize("NFKC", x) for x in LABELS}
BUYER = {unicodedata.normalize("NFKC", x) for x in ("me", "you", "buyer", "customer", "ami", "i", "আমি", "ক্রেতা", "আপনি")}


def turns(text, chat=True):
    out = []
    for line in (text or "").splitlines():
        if not line.strip():
            continue
        m = EXPORT.match(line.replace("\u202f", " ").replace("\u200e", ""))
        if chat and m:
            out.append(Turn(m[5], m[4].strip(), f"{m[1]} {m[2]}{' ' + m[3].lower() if m[3] else ''}"))
            continue
        m = NAMED.match(line)
        if chat and m and normalise(m[1]).text.strip() not in LABELS:
            out.append(Turn(m[2], m[1].strip()))
        elif chat and out and out[-1].when:  # a message with several lines
            out[-1].text += "\n" + line
        else:
            out.append(Turn(line))
    return out


def speakers(text):
    return list(dict.fromkeys(t.speaker for t in turns(text) if t.speaker))


def is_buyer(name, me=""):
    name = normalise(name).text.strip()
    return bool(name) and (name in BUYER or (bool(me) and name == normalise(me).text.strip()))


# --- amounts ----------------------------------------------------------------------------------------------------

AMOUNT = _rx(r"(?:(?P<pre>৳|\btk\.?|\bbdt\.?|\btaka|টাকা|\brs\.?)\s*)?(?<![\d,.])(?P<n>\d{1,3}(?:,\d{2,3})+|\d+)(?P<dec>\.\d+)?(?![\d])\s*"
             r"(?P<mult>k\b|hajar\b|hazar\b|thousand\b|হাজার|lakh\b|lac\b|লাখ|লক্ষ)?\s*(?P<post>৳|/-|/=|tk\b|taka\b|bdt\b|টাকা(?:র|য়)?)?")
MULT = {"k": 1000, "hajar": 1000, "hazar": 1000, "thousand": 1000, "হাজার": 1000, "lakh": 100_000, "lac": 100_000, "লাখ": 100_000, "লক্ষ": 100_000}
ROLES = [
    ("delivery_fee", _rx(r"(?:\b(?:delivery|courier|shipping)\b|ডেলিভারি|ডেলিভারী|কুরিয়ার)(?: ?(?:charges?|fees?|cost|চার্জ|ফি|খরচ))?")),
    ("advance", _rx(r"\b(?:advance|agrim|ogrim|booking|deposit|confirm)\w*|অগ্রিম|অগ্রীম|এডভান্স|অ্যাডভান্স|বুকিং|জামানত|কনফার্ম")),
    ("extra_fee", _rx(r"\b(?:customs?|vat|tax|processing|insurance|packaging|packing|release|service|handling|registration|extra) ?(?:fees?|charges?)?\b|(?<!delivery )(?<!courier )(?<!shipping )\b(?:charges?|fees?)\b|ভ্যাট|ট্যাক্স|কাস্টমস|প্যাকেজিং|প্রসেসিং|ইন্স্যুরেন্স|(?<!ডেলিভারি )(?<!কুরিয়ার )চার্জ|(?<!ডেলিভারি )(?<![\u0980-\u09ff])ফি(?![\u0980-\u09ff])")),
    ("total", _rx(r"\b(?:total|sub ?total|payable|amount|due|pay|send|pathan|pathao|pathaben)\b|মোট|সর্বমোট|পাঠান|পাঠাবেন|পরিশোধ|(?:বিকাশ|নগদ|সেন্ড মানি) কর(?:ুন|বেন)")),
    ("price", _rx(r"\b(?:price|dam|daam|rate|cost|only|offer|mrp|product|item)\b|পণ্য|দাম|মূল্য|মাত্র|অফার|রেট")),
]
FREE_DELIVERY = _rx(r"\bfree (?:home )?(?:delivery|shipping)\b|\bdelivery (?:charge )?free\b|(?:ফ্রি|ফ্রী) (?:হোম )?ডেলিভার[িী]|ডেলিভার[িী] (?:চার্জ )?(?:ফ্রি|ফ্রী)")
UNIT_AFTER = _rx(r"^\s*(?:gb|tb|mb|mah|mp|inch|hz|w\b|kg|gm|g\b|ml|cm|mm|pcs|piece|%|din\b|days?\b|hours?\b|ghonta|mash?\b|months?\b|years?\b|bochor|weeks?\b|সপ্তাহ|জিবি|দিন|মাস|বছর|ঘণ্টা|ঘন্টা|কেজি|পিস|মিনিট|টা\b|x\b|:|am\b|pm\b)")


def taka(n):
    return f"৳{n:,.0f}" if float(n).is_integer() else f"৳{n:,.2f}"


def _role(clause, start, end, piece):
    """The money word closest to the amount decides what the amount is for."""
    best, distance = None, 10**6
    for role, rx in ROLES:
        for m in rx.finditer(clause):
            gap = start - m.end() if m.end() <= start else (m.start() - end) + 3 if m.start() >= end else 0
            if 0 <= gap < distance and gap <= 40:
                best, distance = role, gap
    if best:
        return best
    return "total" if piece == "payment" else "price"


def _amounts(clause, piece):
    for m in AMOUNT.finditer(clause):
        value = float(m["n"].replace(",", "") + (m["dec"] or ""))
        sure = bool(m["pre"] or m["post"] or (m["mult"] and m["mult"] != "k"))
        if m["mult"]:
            value *= MULT[m["mult"]]
        digits = m["n"].replace(",", "")
        if UNIT_AFTER.match(clause[m.end("dec") if m["dec"] else m.end("n"):]) and not sure:
            continue
        if not sure and (len(digits) > 7 or value < 20 or not any(rx.search(clause) for _, rx in ROLES) or re.search(r"[a-z]$|[-/]$", clause[:m.start("n")])
                         or re.match(r"[-/]\d|\w", clause[m.end("n"):])):
            continue
        if len(digits) >= 10 or value <= 0:
            continue
        role = _role(clause, m.start(), m.end(), piece)
        # "Delivery 3" is not a fee, and a year is not a price.
        if not sure and (value < 20 or 1990 <= value <= 2035 and role == "total"):
            continue
        yield role, value, m.start(), m.end()


# --- times and terms --------------------------------------------------------------------------------------------

SPAN = _rx(r"(\d+)\s*(?:(?:-|–|~|to|theke|থেকে|বা|or)\s*(\d+)\s*)?(hours?|hrs?|ghonta|ঘণ্টা|ঘন্টা|days?|din|দিন|weeks?|soptaho|সপ্তাহ|months?|mash?|মাস|years?|yrs?|bochor|bosor|বছর)")
DAYS_IN = [(_rx(r"^(?:h|ghonta|ঘ)"), 1 / 24, "hour"), (_rx(r"^(?:d|দিন)"), 1, "day"), (_rx(r"^(?:w|sop|সপ্তাহ)"), 7, "week"), (_rx(r"^(?:mo|ma|মাস)"), 30, "month"), (_rx(r"^(?:y|b|বছর)"), 365, "year")]
TOPIC = [("warranty", _rx(r"\b(?:warranty|warrenty|guarantee|garanti|waranty)\b|ওয়ারেন্টি|ওয়ারেন্টী|ওয়ারান্টি|গ্যারান্টি")),
         ("returns", _rx(r"\b(?:returns?|refund|exchange|money ?back|ferot|ferat|replacement)\b|ফেরত|রিটার্ন|রিফান্ড|এক্সচেঞ্জ|বদলে")),
         ("delivery_time", _rx(r"\b(?:deliver\w*|courier|shipping|ship|paben|pabe|pouche|pouchabe|pouchay|receive|arrive\w*|within|moddhe)\b|ডেলিভারি|ডেলিভারী|কুরিয়ার|পাবেন|পৌঁছ|মধ্যে|হাতে"))]
SOON = [(_rx(r"\b(?:same day|today|ajke|aj)\b|আজকে(?:ই)?|আজই"), 0, "today"), (_rx(r"\b(?:tomorrow|kalke|kal|next day)\b|আগামীকাল|কালকে"), 1, "tomorrow")]
NONE = _rx(r"\b(?:no|not|without|nai|nei|hobe na|hoy na|jabe na|dei na|non)\b|নেই|নাই|হবে না|হয় না|যাবে না|দেওয়া হয় না|ছাড়া")
YES = _rx(r"\b(?:yes|ache|available|easy|dibo|hobe|obossoi|full)\b|আছে|দেওয়া হবে|হবে|দিব|সহজ")

COD = _rx(r"\bcash on delivery\b|\bcod\b|ক্যাশ অন ডেলিভার[িী]|(?:hate|হাতে) (?:peye|পেয়ে)|(?:product|ponno|পণ্য) (?:peye|পেয়ে|dekhe|দেখে) (?:taka|টাকা|pay|payment)")
BEFORE = _rx(r"\b(?:full|sompurno|puro)\s+(?:payment|taka|advance)\b|\bpayment (?:first|age|aage)\b|\b(?:age|aage) (?:payment|taka|bkash|nagad|pay)\b|\badvance (?:payment|lagbe|korte|dite|den|must)\b|(?:সম্পূর্ণ|পুরো) (?:টাকা|পেমেন্ট)|(?:টাকা|পেমেন্ট|বিকাশ) আগে|আগে (?:টাকা|পেমেন্ট|বিকাশ)|অগ্রিম (?:দিতে|দেন|দিন|লাগবে|পাঠান|পেমেন্ট)")

NO_ADVANCE = _rx(r"\b(?:no|without) (?:any )?advance\b|\badvance (?:lagbe na|dorkar nai|nai|dite hobe na)\b|অগ্রিম (?:লাগবে না|দিতে হবে না|ছাড়া)|(?:অগ্রিম|অ্যাডভান্স) (?:নেই|নাই)")

WALLETS = [("bkash", "bKash", _rx(r"\bbkash\b|বিকাশ")), ("nagad", "Nagad", _rx(r"\bnagad\b|নগদ")), ("rocket", "Rocket", _rx(r"\brocket\b|রকেট")), ("upay", "Upay", _rx(r"\bupay\b|উপায়")),
           ("bank", "Bank", _rx(r"\bbank (?:transfer|account)\b|ব্যাংক (?:ট্রান্সফার|একাউন্ট|অ্যাকাউন্ট)"))]
ACCOUNTS = [("personal", "Personal", _rx(r"\bpersonal\b|পার্সোনাল|পারসোনাল|send ?money|সেন্ড মানি")), ("merchant", "Merchant", _rx(r"\bmerchant\b|মার্চেন্ট")), ("agent", "Agent", _rx(r"\bagent\b|এজেন্ট|cash ?out|ক্যাশ আউট"))]
STORAGE = _rx(r"(\d+)\s*(gb|tb|জিবি)\b")
STATES = [("used", "Used", _rx(r"\b(?:used|second ?hand|2nd hand|purano|puraton|pre-?owned|refurbished)\b|পুরাতন|পুরানো|পুরোনো|সেকেন্ড হ্যান্ড|ব্যবহৃত")),
          ("new", "New", _rx(r"\b(?:brand ?new|new|notun|intact|sealed|unused)\b|(?<![\u0980-\u09ff])নতুন|ইনট্যাক্ট"))]
REAL = [("copy", "Copy", _rx(r"\b(?:master ?copy|first copy|copy|replica|clone|not original|non[- ]original|inspired)\b|কপি|রেপ্লিকা|অরিজিনাল (?:না|নয়)")),
        ("original", "Original", _rx(r"\b(?:original|genuine|authentic)\b|অরিজিনাল|আসল"))]
COLOURS = {"black": "black|kalo|কালো", "white": "white|shada|সাদা", "red": "red|lal|লাল", "blue": "blue|nil|নীল", "green": "green|shobuj|সবুজ", "gold": "gold(?:en)?|সোনালি|গোল্ডেন", "silver": "silver|সিলভার",
           "pink": "pink|golapi|গোলাপি", "grey": "gr[ea]y|ছাই", "yellow": "yellow|holud|হলুদ", "purple": "purple|beguni|বেগুনি", "brown": "brown|বাদামি", "orange": "orange|কমলা", "maroon": "maroon|মেরুন"}
COLOURS = {k: _rx(rf"(?<![\w\u0980-\u09ff])(?:{v})(?![\w\u0980-\u09ff])") for k, v in COLOURS.items()}
SIZE = _rx(r"(?:\bsize\b|সাইজ)\s*[:=-]?\s*(xxl|xl|xs|s|m|l|\d{2})\b")
MODEL = _rx(r"\b(iphone|galaxy|redmi(?: note)?|poco|realme|oppo|vivo|infinix|tecno|pixel|oneplus|ps|playstation|macbook|ipad|airpods|watch)\s?([a-z]{0,2}\d{1,4}[a-z]?)((?:\s(?:pro|max|plus|ultra|mini|air|se|fe|lite))*)")
SHOP = re.compile(r"^\W*(?:shop|page|store|seller|seller name|business|billed by|merchant|account name|a/c name|account holder|name|দোকান(?:ের নাম)?|পেজ(?:ের নাম)?|নাম|প্রতিষ্ঠান|বিক্রেতা)\s*[:=-]\s*(.{2,60})$", re.I)


def _length(m):
    number, unit = int(m[2] or m[1]), m[3]
    days, word = next((n, w) for rx, n, w in DAYS_IN if rx.match(unit))
    first = f"{m[1]}-{m[2]}" if m[2] else m[1]
    return number * days, f"{first} {word}{'' if first == '1' else 's'}"


def _clauses(text):
    """Pieces of one line, with their place in it. A comma inside 1,250 does not split."""
    start = 0
    for m in re.finditer(r"[।!?;|•\n]|[.,](?!\d)|(?<!\d)[.,]| (?:and|but|ar|kintu|আর|এবং|কিন্তু) ", text):
        yield start, text[start:m.start()]
        start = m.end()
    yield start, text[start:]


def read_line(text, piece):
    """Yield (field, value, shown) for one line of text."""
    n = normalise(text).text
    seen = set()

    def once(field, value, shown):
        if (field, value) not in seen:
            seen.add((field, value))
            return [(field, value, shown)]
        return []

    phones = {v for k, v, _, _ in extract(text) if k == "phone"}
    plain = re.sub(r"(?:\+?88)?[\s-]?0?1[3-9](?:[\s-]?\d){8}|https?://\S+|\S+\.(?:com|net|org|xyz|top|shop|store|online|site|bd)\S*", " # ", n)
    if FREE_DELIVERY.search(plain):
        yield from once("delivery_fee", 0.0, "Free")
    for _, clause in _clauses(plain):
        for role, value, _, _ in _amounts(clause, piece):
            yield from once(role, value, taka(value))
        topics = [(name, m) for name, rx in TOPIC for m in rx.finditer(clause)]
        spans = list(SPAN.finditer(clause))
        for m in spans:
            close = min(topics, key=lambda x: min(abs(x[1].start() - m.end()), abs(m.start() - x[1].end())) + (6 if x[0] == "delivery_time" else 0), default=None)
            days, shown = _length(m)
            if close:
                yield from once(close[0], days, shown)
        for name, m in topics:
            after = clause[m.end():m.end() + 22]
            if spans or name == "delivery_time":
                continue
            if NONE.search(clause[max(0, m.start() - 14):m.start()]) or NONE.search(after):
                yield from once(name, 0.0, "None")
            elif name == "returns" and YES.search(clause):
                yield from once(name, "yes", "Offered, no time given")
        if any(name == "delivery_time" for name, _ in topics) and not spans:
            for rx, days, shown in SOON:
                if rx.search(clause):
                    yield from once("delivery_time", days, shown)
                    break
    cod = COD.search(plain)
    if cod and not NONE.search(plain[cod.end():cod.end() + 16]) and not re.search(r"\bno $", plain[:cod.start()]):
        yield from once("pay_when", "after", "Pay when it arrives")
    elif NO_ADVANCE.search(plain):
        yield from once("pay_when", "after", "Pay when it arrives")
    elif BEFORE.search(plain) or cod or any(field == "advance" for field, _ in seen):
        yield from once("pay_when", "before", "Pay before delivery")
    for m in STORAGE.finditer(plain):
        yield "_gb", int(m[1]) * (1024 if m[2] == "tb" else 1), m[0]
    for field, table in (("condition", STATES), ("original", REAL)):
        hit = next(((v, s) for v, s, rx in table if rx.search(plain)), None)
        if hit:
            yield from once(field, *hit)
    for name, rx in COLOURS.items():
        if rx.search(plain):
            yield from once("colour", name, name.capitalize())
    for m in SIZE.finditer(plain):
        yield from once("size", m[1], m[1].upper())
    for m in MODEL.finditer(plain):
        value = " ".join(f"{m[1]} {m[2]}{m[3]}".split())
        yield from once("model", value, value.title())
    for value, shown, rx in WALLETS:
        if rx.search(plain) and (phones or piece in {"payment", "invoice"} or re.search(r"\b(?:pay|send|payment|korun|koren)\b|করুন|করবেন|পেমেন্ট", plain)):
            yield from once("wallet", value, shown)
    if piece in {"payment", "invoice"} or phones:
        for value, shown, rx in ACCOUNTS:
            if rx.search(plain):
                yield from once("account_type", value, shown)
    m = SHOP.match(text.strip())
    if m and not re.search(r"\d{5}", m[1]):
        yield from once("shop", normalise(m[1]).text.strip(), m[1].strip())
    for kind, value, a, b in extract(text):
        if kind == "phone":
            yield from once("payee", value, value)
        elif kind == "link":
            from urllib.parse import urlsplit
            yield from once("link", registrable_domain(urlsplit(value).hostname or ""), text[a:b][:80])


def read(piece, text, me=""):
    """All claims in one piece of evidence. In a chat, what the buyer wrote is a question, not a promise."""
    out, order = [], 0
    for turn in turns(text, chat=piece in {"chat", "voice"}):
        if is_buyer(turn.speaker, me):
            continue
        for line in turn.text.splitlines():
            order += 1
            sizes = []
            for field, value, shown in read_line(line, piece):
                if field == "_gb":
                    sizes.append((value, shown))
                    continue
                out.append(Claim(field, value, shown, piece, line.strip()[:240], turn.speaker, turn.when, order))
            if sizes:  # "8 GB / 128 GB": the larger one is the storage
                value, _ = max(sizes)
                if value >= 16:
                    out.append(Claim("storage", value, f"{value // 1024} TB" if value >= 1024 and value % 1024 == 0 else f"{value} GB", piece, line.strip()[:240], turn.speaker, turn.when, order))
    return out
