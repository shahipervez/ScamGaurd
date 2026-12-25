"""Puts the four kinds of evidence together: message rules, link checks, approved reports and known scam types."""
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

from core.privacy import defang, mask_phone
from core.text import extract, language_of, registrable_domain, to_ascii_digits
from scams.models import EmergencyContact, Identifier, IdentifierKind, ScamType

from . import links, llm
from .models import CheckResult
from .rules import RULES, Signal, judge, message_signals

MAX_LINKS = 3
_pool = ThreadPoolExecutor(6, thread_name_prefix="check")

NOW = {
    "high": ["Do not pay, reply, click or share a code.",
             "Call the company or person yourself, on a number you already trust.",
             "Show this to one person you trust before you do anything.",
             "Keep the message. Take a screenshot before you block the sender."],
    "careful": ["Stop for ten minutes. A real offer will still be there.",
                "Call the company or person yourself, on a number you already trust.",
                "Never share an OTP, PIN or password, whoever asks."],
    "none": ["We found no reports. That does not prove it is genuine.",
             "If it asks for money or a code, check with someone you trust first."],
}


def report_signal(count, spans):
    # Two reports ask for care. It takes three independent, approved ones to reach High risk without any other sign.
    return Signal("reports", f"Reported by {count} people", "Different people reported this to us and a moderator approved the reports.",
                  min(90, 25 + 12 * count), True, spans, group="reports")


def utf16(text):
    """Positions as JavaScript counts them, so marks stay in place after an emoji."""
    if text.isascii():
        return lambda i: i
    table, total = [0], 0
    for ch in text:
        total += 2 if ord(ch) > 0xFFFF else 1
        table.append(total)
    return lambda i: table[i]


def check(text, source="text"):
    text = text.strip()
    found = extract(text)
    signals = message_signals(text)
    checks, facts, items, seen = [], [], [], {}
    jobs = []
    for kind, value, start, end in found:
        if (kind, value) in seen:
            seen[kind, value]["spans"].append((start, end))
            continue
        shown = mask_phone(value) if kind == IdentifierKind.PHONE else text[start:end]
        item = {"kind": kind, "value": value, "spans": [(start, end)], "shown": shown, "reports": 0}
        seen[kind, value] = item
        items.append(item)
        if kind != IdentifierKind.PHONE and len(jobs) < MAX_LINKS:
            url = value if "://" in value else f"https://{value}"
            jobs.append((item, _pool.submit(links.check_link, url, text[start:end], [(start, end)])))
    final_urls = []
    for item, job in jobs:
        result = job.result()
        signals += result.signals
        facts += [f for f in result.facts if f not in facts]
        checks += [{"name": c.name, "state": c.state, "note": c.note, "about": defang(item["value"])} for c in result.checks]
        if item["kind"] == IdentifierKind.LINK and registrable_domain(urlsplit(result.final_url).hostname or "") in links.OWN | links.SHORTENERS:
            item["platform"] = True  # reports about facebook.com or bit.ly as a whole would mean nothing
        if result.final_url != item["value"] and item["kind"] == IdentifierKind.LINK:
            final_urls.append((result.final_url, item))
    for item, value in [(i, i["value"]) for i in items] + [(i, u) for u, i in final_urls]:
        if item.get("platform"):
            continue
        row = Identifier.lookup_value(item["kind"], value)
        n = row.public_count() if row else 0
        if n:
            item["reports"] = max(item["reports"], n)
            item["reply"] = row.owner_reply
            signals.append(report_signal(n, item["spans"]))
    if items:
        checks.insert(0, {"name": "Reports from other people", "state": "done", "note": "", "about": ""})
    checks.append({"name": "Words used in scams", "state": "done", "note": "", "about": ""})
    digits = "".join(c for c in to_ascii_digits(text) if c.isdigit())
    if len(digits) <= 11 and len(text) <= 16:
        contact = EmergencyContact.objects.filter(number=digits, checked_at__isnull=False).first()
        if contact:
            facts.append(f"{contact.number} is the official number of {contact.name}. Callers can fake the number you see, so hang up and dial it yourself.")

    # The same code from two links counts once.
    merged = {}
    for s in signals:
        if s.code in merged:
            merged[s.code].spans = sorted(set(merged[s.code].spans) | set(s.spans))
        else:
            merged[s.code] = s
    analysis = judge(list(merged.values()))
    types = {t.slug: t for t in ScamType.objects.filter(slug__in=analysis.scam_types[:2])}
    types = [types[slug] for slug in analysis.scam_types[:2] if slug in types] if analysis.level != "none" else []
    row = CheckResult.objects.create(level=analysis.level, source=source, language=language_of(text), scam_type=types[0] if types else None,
                                     reasons=[s.code for s in analysis.signals])
    return {"row": row, "analysis": analysis, "items": items, "facts": facts, "checks": checks, "types": types,
            "explanation": llm.explain(text, analysis.signals, "bn" if row.language == "bn" else "en")}


CATALOG = {code: (title, why) for code, title, why, *_ in RULES}
CATALOG["reports"] = ("Reported by other people", "Different people reported this to us and a moderator approved the reports.")
CATALOG.update({
    code: (title.format(brand="a known company", days="a few", tld="a cheap ending"), why.format(brand="that company", days="", tld=""))
    for code, (title, why) in links.TITLES.items()})


def public_reasons(row):
    """Reasons for a shared result: general wording only, because the message itself was not kept."""
    return [{"code": c, "title": CATALOG[c][0], "why": CATALOG[c][1]} for c in row.reasons if c in CATALOG]
