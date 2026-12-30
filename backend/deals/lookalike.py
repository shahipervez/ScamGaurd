"""Compares a page you were shown with the page you know. It explains what is alike and what is not. It never says "fake"."""
import re
from difflib import SequenceMatcher
from urllib.parse import urlsplit

import cv2
import numpy as np
from django.conf import settings

from checker import links
from core.fetcher import FetchError
from core.text import facebook_page, normalise, normalise_url, registrable_domain

DECOR = re.compile(r"\b(?:official|original|real|bd|bangladesh|shop|store|online|page|the|ltd|limited)\b|[^\w\u0980-\u09ff]+")


def plain(name):
    """How a name looks at a glance: 0 becomes o, Cyrillic а becomes a, and words like "official" drop out."""
    return DECOR.sub("", normalise(name).text.translate(links.SWAPS))


def marks(a, b):
    """Where two texts differ: [start, end] in each."""
    ma, mb = [], []
    for op, a0, a1, b0, b1 in SequenceMatcher(None, a.lower(), b.lower(), autojunk=False).get_opcodes():
        if op != "equal":
            if a1 > a0:
                ma.append([a0, a1])
            if b1 > b0:
                mb.append([b0, b1])
    return ma, mb


def logo_likeness(a, b):
    """0 to 1. Compares the shapes (how the light and dark parts lie) and the colours of two pictures."""
    def look(im):
        im = np.asarray(im)
        small = cv2.GaussianBlur(cv2.resize(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (32, 32), interpolation=cv2.INTER_AREA), (3, 3), 0).astype(np.float64)
        small -= small.mean()
        hist = cv2.calcHist([cv2.cvtColor(im, cv2.COLOR_RGB2HSV)], [0, 1, 2], None, [12, 4, 4], [0, 180, 0, 256, 0, 256])
        return small, float(np.sqrt((small**2).sum())), cv2.normalize(hist, None, alpha=1, norm_type=cv2.NORM_L1)
    (a1, na, ca), (b1, nb, cb) = look(a), look(b)
    shape = float((a1 * b1).sum() / (na * nb)) if na > 1 and nb > 1 else 0.0
    colour = 1 - float(cv2.compareHist(ca, cb, cv2.HISTCMP_BHATTACHARYYA))
    return round(0.7 * max(0.0, (shape - 0.4) / 0.6) + 0.3 * colour, 2)


def _address(value):
    url = normalise_url(value or "")
    if not url:
        return None
    page = facebook_page(url)
    host = links._unicode_host(urlsplit(url).hostname or "")
    return {"url": url, "page": page, "shown": page or registrable_domain(host)}


def row(code, state, title, title_bn, why, why_bn, known="", shown="", known_marks=(), shown_marks=()):
    return {"code": code, "state": state, "title": title, "title_bn": title_bn, "why": why, "why_bn": why_bn, "known": known, "shown": shown,
            "known_marks": list(known_marks), "shown_marks": list(shown_marks)}


def compare(known_name="", shown_name="", known_url="", shown_url="", known_logo=None, shown_logo=None):
    rows, alike = [], []
    if known_name and shown_name:
        a, b = known_name.strip(), shown_name.strip()
        ka, kb = marks(a, b)
        if normalise(a).text == normalise(b).text:
            alike.append("name")
            rows.append(row("name", "same", "The name is exactly the same", "নাম হুবহু এক", "Anyone can choose any name on Facebook, so this proves nothing.", "ফেসবুকে যে কেউ যেকোনো নাম দিতে পারে, তাই এতে কিছু প্রমাণ হয় না।", a, b))
        elif plain(a) == plain(b) or SequenceMatcher(None, plain(a), plain(b)).ratio() >= 0.82:
            alike.append("name")
            rows.append(row("name", "close", "The name is almost the same", "নাম প্রায় এক", "Look at the marked letters.", "দাগ দেওয়া অক্ষরগুলো দেখুন।", a, b, ka, kb))
        else:
            rows.append(row("name", "different", "The names are different", "নাম আলাদা", "They do not look like the same name.", "দেখতে একই নাম মনে হয় না।", a, b))
    known, shown = _address(known_url), _address(shown_url)
    different_address = False
    if known and shown:
        a, b = known["shown"], shown["shown"]
        if a == b:
            rows.append(row("address", "same", "It is the same address", "একই ঠিকানা", "This is the page you gave as the real one.", "আপনি যেটাকে আসল বলেছেন, এটা সেটাই।", a, b))
        else:
            different_address = True
            close = links.imitated_brand(urlsplit(shown["url"]).hostname or "") or SequenceMatcher(None, plain(a.split(".")[0] if not known["page"] else a), plain(b.split(".")[0] if not shown["page"] else b)).ratio() >= 0.75
            ka, kb = marks(a, b)
            rows.append(row("address", "close" if close else "different", "The address is close, but it is not the same" if close else "The address is different", "ঠিকানা কাছাকাছি, কিন্তু এক নয়" if close else "ঠিকানা আলাদা",
                            "The address is the part nobody can copy. Look at the marked letters." if close else "The address is the part nobody can copy.", "ঠিকানা কেউ নকল করতে পারে না। দাগ দেওয়া অক্ষরগুলো দেখুন।" if close else "ঠিকানা কেউ নকল করতে পারে না।", a, b, ka, kb))
    if shown and not shown["page"]:
        for s in links.offline(shown["url"], shown_url):
            rows.append(row(s.code, "note", s.title, "", s.why, "", shown=shown["shown"]))
        if settings.LINK_CHECKS_ONLINE and registrable_domain(shown["url"].split("/")[2]) not in links.OWN:
            try:
                days = links.domain_age(registrable_domain(shown["url"].split("/")[2]))
            except FetchError:
                days = None
            if days is not None and days < 180:
                rows.append(row("age", "note", f"The website is {max(days, 0)} days old", f"ওয়েবসাইটের বয়স {max(days, 0)} দিন", "New is not proof of a scam, but compare it with the real one.", "নতুন মানেই প্রতারণা নয়, তবে আসলটার সঙ্গে মিলিয়ে দেখুন।", shown=shown["shown"]))
    if known_logo is not None and shown_logo is not None:
        n = logo_likeness(known_logo, shown_logo)
        state = "close" if n >= 0.72 else "unsure" if n >= 0.5 else "different"
        if state == "close":
            alike.append("logo")
        rows.append(row("logo", state, {"close": "The pictures look alike", "unsure": "The pictures are partly alike", "different": "The pictures look different"}[state],
                        {"close": "ছবি দুটি একই রকম", "unsure": "ছবি দুটি কিছুটা মেলে", "different": "ছবি দুটি আলাদা"}[state],
                        "A logo can be copied in a second. It says nothing about who owns the page." if state == "close" else "We compared shapes and colours.",
                        "লোগো এক সেকেন্ডেই নকল করা যায়। পেজ কার, তা এতে বোঝা যায় না।" if state == "close" else "আকার ও রং মিলিয়ে দেখেছি।"))
    if known and shown and not different_address:
        result = "same_page"
    elif alike and different_address:
        result = "looks_alike"
    elif rows and any(r["state"] in {"same", "close"} for r in rows):
        result = "partly"
    else:
        result = "not_enough" if len(rows) < 2 else "different"
    return {"result": result, "rows": rows}
