"""Find and remove personal details. Used on everything before it can become public.

A filter cannot be perfect, so nothing relies on it alone: people's text is also approved by a moderator.
"""
import re
from urllib.parse import urlsplit

from .text import PHONE_RX, URL_RX, normalise, normalise_phone, registrable_domain

MASKS = {"phone": "[number hidden]", "id_number": "[number hidden]", "email": "[email hidden]",
         "person": "[name hidden]", "address": "[address hidden]", "link": "[link hidden]"}

EMAIL_RX = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
# 6 or more digits, allowing separators: account, card, NID, passport-style and transaction numbers.
NUMBER_RX = re.compile(r"(?<![\d.,])\d(?:[ -]?\d){5,}(?![\d])")
ADDRESS_RX = re.compile(
    r"(?:house|flat|holding|road|বাসা|বাড়ি|ফ্ল্যাট|হোল্ডিং|রোড)\s*(?:no\.?|number|নং|নম্বর)?\s*[:#-]?\s*\d+[a-z]?"
    r"(?:\s*,?\s*(?:road|block|sector|lane|রোড|ব্লক|সেক্টর|লেন)\s*(?:no\.?|নং)?\s*[:#-]?\s*[\da-z]+)*")

_EN_TITLES = r"(?:md\.?|mohammad|mohammed|muhammad|mohd\.?|mst\.?|mosammat|mr\.?|mrs\.?|ms\.?|dr\.?|sheikh|sk\.?|engr\.?|adv\.?|haji)"
EN_NAME_RX = re.compile(rf"\b(?i:{_EN_TITLES})\s+(?:[A-Z][\w'-]+)(?:\s+[A-Z][\w'-]+){{0,3}}")
EN_NAMED_RX = re.compile(r"\b(?:named|name is|called himself|called herself|identified as|name:)"
                         r"\s+((?:[A-Z][\w'-]+)(?:\s+[A-Z][\w'-]+){0,3})")
BN_NAME_RX = re.compile(r"(?:মোঃ|মো\.|মো:|মোহাম্মদ|মুহাম্মদ|মোছাঃ|মোছা\.|মোসাম্মৎ|জনাব|জনাবা|ডা\.|শেখ|মিসেস)\s*[\u0980-\u09ff]+(?:\s+[\u0980-\u09ff]+)?")
BN_NAMED_RX = re.compile(r"(?:নাম|নামের|নামে)\s*[:ঃ-]\s*([\u0980-\u09ff]+(?:\s+[\u0980-\u09ff]+)?)")
_BN_SURNAMES = ("হোসেন|হোসাইন|ইসলাম|রহমান|আহমেদ|আহমদ|আহম্মেদ|খান|চৌধুরী|উদ্দিন|মিয়া|মিয়া|আক্তার|আখতার|বেগম|খাতুন|আলী|আলম|হক|হাসান|"
                "সরকার|মণ্ডল|মন্ডল|সিকদার|শিকদার|তালুকদার|ভূঁইয়া|ভূঁইয়া|মোল্লা|মজুমদার|দাস|রায়|রায়|সাহা|ঘোষ|পাল|সুলতানা|পারভীন|কবির|করিম|রানা")
BN_SURNAME_RX = re.compile(rf"[\u0980-\u09ff]+\s+(?:{_BN_SURNAMES})(?:কে|ের|র|সহ)?(?![\u0980-\u09ff])")
_EN_SURNAMES = ("hossain|hossen|hussain|islam|rahman|ahmed|ahmad|khan|chowdhury|choudhury|uddin|mia|miah|akter|akhter|akther|"
                "begum|khatun|ali|alam|haque|hasan|hassan|sarkar|sarker|mondal|sikder|talukder|bhuiyan|molla|mollah|majumder|"
                "das|roy|saha|ghosh|paul|sultana|parvin|parveen|kabir|karim|rana")
EN_SURNAME_RX = re.compile(rf"\b(?:[A-Z][\w'.-]*\s+){{1,3}}(?i:{_EN_SURNAMES})\b")

# Capitalised at the start of a sentence, but not part of the name that follows.
FILLER = {"the", "a", "an", "and", "in", "of", "to", "by", "for", "with", "from", "is", "was", "are", "at", "on", "but",
          "when", "then", "after", "before", "police", "bank", "bangladesh", "dhaka", "facebook"}


def _person_spans(original):
    for rx, group in ((EN_NAME_RX, 0), (EN_NAMED_RX, 1), (BN_NAME_RX, 0), (BN_NAMED_RX, 1), (BN_SURNAME_RX, 0)):
        for m in rx.finditer(original):
            yield m.start(group), m.end(group)
    for m in EN_SURNAME_RX.finditer(original):
        words = list(re.finditer(r"\S+", m.group()))
        while words and words[0].group().lower() in FILLER:
            words.pop(0)
        if len(words) >= 2:
            yield m.start() + words[0].start(), m.end()


def find_personal(original: str, links=False):
    """Return [(kind, start, end)] in the original text, without overlaps."""
    if not original:
        return []
    n = normalise(original)
    spans = [("email", *n.span(m.start(), m.end())) for m in EMAIL_RX.finditer(n.text)]
    urls = [(m.start(), m.end()) for m in URL_RX.finditer(n.text)]
    if links:
        spans += [("link", *n.span(a, b)) for a, b in urls]
    spans += [("phone", *n.span(m.start(), m.end())) for m in PHONE_RX.finditer(n.text)]
    for m in NUMBER_RX.finditer(n.text):
        digits = re.sub(r"\D", "", m.group())
        if re.fullmatch(r"(?:19|20)\d{6}|\d{1,2}(?:0[1-9]|1[0-2])(?:19|20)\d\d", digits) and re.search(r"[ -]", m.group()):
            continue  # a date such as 25-12-2026
        spans.append(("id_number", *n.span(m.start(), m.end())))
    spans += [("address", *n.span(m.start(), m.end())) for m in ADDRESS_RX.finditer(n.text)]
    spans += [("person", a, b) for a, b in _person_spans(original)]
    spans.sort(key=lambda s: (s[1], -s[2]))
    clean, end = [], -1
    for kind, a, b in spans:
        if a >= end:
            clean.append((kind, a, b))
            end = b
        elif b > end:  # overlapping: widen the previous span so no tail leaks
            k, pa, _ = clean[-1]
            clean[-1] = (k, pa, b)
            end = b
    return clean


def redact(original: str, links=True) -> str:
    out, pos = [], 0
    for kind, a, b in find_personal(original or "", links=links):
        out += [original[pos:a], MASKS[kind]]
        pos = b
    return "".join(out) + (original or "")[pos:]


def personal_kinds(original: str) -> list[str]:
    return sorted({k for k, _, _ in find_personal(original)})


def mask_phone(phone: str) -> str:
    """01712345678 -> 017*****678"""
    phone = normalise_phone(phone) or phone
    return f"{phone[:3]}*****{phone[-3:]}" if len(phone) >= 9 else "*****"


def defang(url: str) -> str:
    """Show a reported site without making it clickable: example[.]xyz"""
    host = urlsplit(url).hostname or url
    return registrable_domain(host).replace(".", "[.]")
