"""CrowdSignal: groups of reports that look like one campaign, before any single number or page is confirmed.

Staff only. It uses plain word overlap and shared numbers or sites, so a moderator can see exactly why two reports were joined.
Nothing here is published, and a pattern is a reason to look, not a finding about anyone.
"""
from collections import Counter
from datetime import timedelta
from urllib.parse import urlsplit

from django.utils import timezone

from checker.rules import message_signals
from core.privacy import defang, mask_phone
from core.text import extract, registrable_domain

from .models import Story
from .service import words

DAYS = 45
MOST = 300
ALIKE = 0.32
COMMON = set("the and was that this with they from have had said for you your then after when were not but his her she him told asked would will "
             "are is it to of in on me my he ami amar tara ache kore theke taka tk bkash nagad এবং আমি আমার আমাকে তারা একটি করে থেকে টাকা বলে তারপর একজন সে করতে জন্য "
             "ছিল হয়েছে নম্বর বিকাশ নগদ পর এক না ও".split())


def _look(story):
    text = f"{story.private_title}\n{story.private_body}"
    sure = set()
    for kind, value, _, _ in extract(text):
        host = registrable_domain(urlsplit(value).hostname or "") if kind == "link" else ""
        if kind == "link" and host in {"facebook.com", "youtube.com", "google.com", "bit.ly", "wa.me", "t.me"}:
            continue
        sure.add((kind, host or value))
    return {"story": story, "words": words(text) - COMMON, "sure": sure, "tricks": {(s.code, s.title) for s in message_signals(text)}}


def _joined(a, b):
    if a["sure"] & b["sure"]:
        return True
    n, m = a["words"], b["words"]
    if len(n) < 6 or len(m) < 6:
        return False
    overlap = len(n & m) / len(n | m)
    same_tricks = {c for c, _ in a["tricks"]} & {c for c, _ in b["tricks"]}
    return overlap >= ALIKE or (overlap >= ALIKE * 0.62 and len(same_tricks) >= 2)


def patterns():
    rows = (Story.objects.filter(created_at__gt=timezone.now() - timedelta(days=DAYS)).exclude(status__in=["rejected", "withdrawn"])
            .select_related("scam_type", "district").order_by("-created_at")[:MOST])
    looks = [_look(s) for s in rows]
    parent = list(range(len(looks)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i in range(len(looks)):
        for j in range(i):
            if root(i) != root(j) and _joined(looks[i], looks[j]):
                parent[root(i)] = root(j)
    groups = {}
    for i, look in enumerate(looks):
        groups.setdefault(root(i), []).append(look)
    week = timezone.now() - timedelta(days=7)
    out = []
    for group in groups.values():
        people = {g["story"].reporter_key for g in group}
        if len(group) < 2 or len(people) < 2:  # one person writing twice is not a pattern
            continue
        shared = Counter(x for g in group for x in g["sure"])
        used = Counter(w for g in group for w in g["words"])
        tricks = Counter(t for g in group for t in g["tricks"])
        dates = sorted(g["story"].created_at for g in group)
        out.append({
            "reports": len(group), "people": len(people), "first": dates[0], "last": dates[-1], "this_week": sum(d > week for d in dates),
            "districts": len({g["story"].district_id for g in group if g["story"].district_id}),
            "scam_type": next((g["story"].scam_type.name for g in group if g["story"].scam_type), ""),
            "shared": [mask_phone(v) if k == "phone" else defang(f"https://{v}") if k == "link" else v for (k, v), n in shared.most_common(6) if n > 1],
            "words": [w for w, n in used.most_common(40) if n > len(group) / 2 and not w.isdigit()][:8],
            "tricks": [title for (_, title), n in tricks.most_common(5) if n > 1],
            "stories": [{"id": s.public_id, "title": s.private_title, "status": s.status, "is_sample": s.is_sample} for s in (g["story"] for g in group[:12])]})
    return sorted(out, key=lambda p: (-p["this_week"], -p["people"]))[:30]
