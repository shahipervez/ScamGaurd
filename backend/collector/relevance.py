"""Is this about a scam that could hit an ordinary person? Word lists, no AI: the same headline always gets the same score."""
import re
import unicodedata

from core.models import District
from core.privacy import personal_kinds
from core.text import normalise
from scams.models import ScamType

PUBLISH, REVIEW = 0.6, 0.35


def _rx(p):
    return re.compile(unicodedata.normalize("NFKC", p))


STRONG = _rx(r"প্রতারণা|প্রতারক|প্রতারিত|ঠকিয়ে|মলম পার্টি|অজ্ঞান পার্টি|টাকা হাতিয়ে|হাতিয়ে নেও|হাতিয়ে নিয়ে|"
             r"\bscam\w*|\bphishing\b|\bswindl\w+|\bponzi\b|\bcon (?:man|artist|call)|\bidentity theft\b|\bimpersonat\w+")
# These alone also describe fake news, bank hacks and forged papers.
WEAK = _rx(r"জালিয়াতি|জালিয়াত|ভুয়া|হ্যাক|ফাঁদ|হাতিয়ে|\bfraud\w*|\bfake\b|\bhack\w*|\bdup(?:ed|ing)\b|\bcheat(?:ed|ing|s)?\b|\btricked\b|\bimpostors?\b")
PEOPLE = _rx(r"অনলাইন|ফেসবুক|টেলিগ্রাম|হোয়াটসঅ্যাপ|বিকাশ|নগদ|ওটিপি|অ্যাপ|চাকরি|বিদেশ|ভিসা|লটারি|মোবাইল|গ্রাহক|বিনিয়োগ|সাইবার|ফোনে|"
             r"\bonline\b|\bfacebook\b|\btelegram\b|\bwhatsapp\b|\bbkash\b|\bnagad\b|\botp\b|\bapps?\b|\bjobs?\b|\bvisa\b|\blottery\b|\bcyber\w*|"
             r"\bmobile (?:banking|phone|financial)|\bcustomers?\b|\bconsumers?\b|\binvest(?:ors?|ment)\b|\btexts?\b|\bemails?\b|\bcallers?\b|\bimpostors?\b")
# The word "fraud" also belongs to loan defaults, politics, sport and film.
OTHER = _rx(r"ঋণ খেলাপি|ঋণ জালিয়াতি|অর্থ পাচার|দুদক|নির্বাচন|ভোট|শেয়ারবাজার|শেয়ার কেলেঙ্কারি|সিনেমা|নাটক|গানের|ফিফা|বিশ্বকাপ|ক্রিকেট|ফুটবল|পেনাল্টি|"
            r"বিসিবি|ভুয়া খবর|গুজব|মুক্তিযোদ্ধা|সনদ জালিয়াতি|প্রশ্নফাঁস|দাবিতে ছড়ানো|ভিডিওটি পুরোনো|"
            r"\bloan default|\bmoney launder\w+|\belections?\b|\bvot(?:e|es|ers?|ing)\b|\bmatch(?:es)?\b|\bcricket\w*|\bfootball\w*|\bfilms?\b|\bmovies?\b|"
            r"\bfalsely claim\w*|\bold video\b|\btax fraud\b|\bfake news\b|\bmisinformation\b|\bdisinformation\b|"
            r"\bdeepfake video of\b|\bembezzl\w+|\bbox office\b|\bcapital market\b")
EVENT = _rx(r"গ্রেপ্তার|গ্রেফতার|আটক|কারাগারে|রিমান্ড|দণ্ড|মামলা|খোয়া|খুইয়ে|হারিয়ে|লুট|উদ্ধার|\barrest\w*|\bdetain\w*|\bheld\b|\bjailed\b|\bsentenced?\b|\bcharged?\b|"
            r"\blost\b|\bloses?\b|\bvictims?\b|\bcase filed\b|\bsued?\b|\bnabbed\b|\bbusted\b|\bremand\w*")

# A person in a headline without a surname we know: hold unless it clearly speaks of a group or a role.
ACTION = _rx(r"গ্রেপ্তার|গ্রেফতার|আটক|কারাগারে|রিমান্ড|দণ্ড|জামিন|স্বীকারোক্তি")
GROUP = _rx(r"চক্র|সদস্য|\d+ জন|জন |প্রতারক|যুবক|নারী|ব্যক্তি|তরুণ|তরুণী|হোতা|কর্মকর্তা|নাগরিক|শিক্ষার্থী|দম্পতি|পার্টি")
EN_CAPS = re.compile(r"(?:(?<=^)|(?<=[a-z,;:'’\"] ))(?:[A-Z][a-z]+(?:[ -]|$)){2,}")
# Capitalised words that are not somebody's name.
KNOWN = set("""
act adha affairs apple april arabia august bangladesh bank bazar bd bkash black branch christmas cid city club commission court cox crime cyber
december detective dhaka digital east eid facebook february federal fitr foreign friday google high home hong islami january july june kong kuala
lanka lumpur march may medicare metropolitan middle ministry nagad new north november october play police press rab rocket saudi security september
social sonali south sri states store supreme telecom telegram trade ul united university west whatsapp york
""".split())


def may_name_a_person(title):
    if "person" in personal_kinds(title):
        return True
    text = normalise(title).text
    if ACTION.search(text) and not GROUP.search(text):
        return True
    places = _places()[1]
    # A headline written in Title Case gives no clue, so it is held whenever it is about an arrest.
    words = [w for w in re.findall(r"[A-Za-z][\w'’-]*", title) if len(w) > 3]
    if len(words) > 4 and sum(w[0].isupper() for w in words) / len(words) > 0.8:
        return bool(re.search(r"arrest|jail|charge|convict|sentenc|held|remand|accused", text))
    return any(not all(w.lower() in KNOWN or w.lower() in places for w in re.split(r"[ -]+", m.group().strip())) for m in EN_CAPS.finditer(title))


_known = {}


def _places():
    """District names do not change, so they are read once."""
    if _known:
        return _known["places"]
    rows = list(District.objects.all())
    pairs = [(normalise(n).text, d.slug) for d in rows for n in (d.name, d.name_bn, {"Chattogram": "Chittagong", "Cumilla": "Comilla", "Bogura": "Bogra",
                                                                                   "Jashore": "Jessore", "Barishal": "Barisal"}.get(d.name)) if n]
    found = pairs, {w for n, _ in pairs for w in n.replace("'", " ").split()}
    if rows:
        _known["places"] = found
    return found


def district_of(text):
    hits = []
    for name, slug in _places()[0]:
        at = text.find(name)
        # Bangla endings (ঢাকায়, ঢাকার) stay attached to the name, so only the start has to be a word start.
        if at >= 0 and (at == 0 or not text[at - 1].isalnum()) and (not name.isascii() or not text[at + len(name):at + len(name) + 1].isalpha()):
            hits.append((at, slug))
    return District.objects.filter(slug=min(hits)[1]).first() if hits else None


def _type_of(title, hint):
    best, found = 1, None  # one stray word in the description is not enough
    for row in ScamType.objects.only("pk", "slug", "keywords"):
        points = sum((3 if k in title else 1) for k in (normalise(k).text for k in row.keywords) if k in title or k in hint)
        if points > best:
            best, found = points, row
    return found


def judge(title, hint="", region="bd"):
    """(score from 0 to 1, scam type, district, is it an event)."""
    head, body = normalise(title).text, normalise(hint).text
    both = f"{head} {body}"
    score = 0.0
    if STRONG.search(head):
        score += 0.55
    elif STRONG.search(body):
        score += 0.2
    score += 0.2 * min(2, len(set(WEAK.findall(head))))
    kind = _type_of(head, body) if score or PEOPLE.search(head) else None
    if kind:
        score += 0.2
    if score and PEOPLE.search(head):
        score += 0.15
    elif score and PEOPLE.search(body):
        score += 0.05
    if score and EVENT.search(head):
        score += 0.1
    if score and region == "world":  # a consumer agency's alert feed is about scams already
        score += 0.15
    if OTHER.search(head):
        score -= 0.45
    elif OTHER.search(body):
        score -= 0.15
    return round(max(0.0, min(1.0, score)), 2), kind, district_of(both), bool(EVENT.search(both))
