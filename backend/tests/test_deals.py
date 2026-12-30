"""The deal check: what it reads, what it says, and what it must never give away."""
import io
import json
from datetime import timedelta

import cv2
import numpy as np
import pytest
from django.utils import timezone
from PIL import Image, ImageDraw

from core.tasks import apply_retention
from deals import lookalike, qr, speech
from deals.claims import read, turns
from deals.compare import MISSING, TEXTS, compare
from deals.models import SharedCase
from stories.models import Story

LISTING = "Samsung Galaxy A54 5G 8GB/128GB brand new intact\nPrice: 28,500 tk only\nCash on delivery. Free delivery\n1 year official warranty, 7 days return\nPage: Gadget Bazar BD"
CHAT = """31/12/26, 9:10 pm - Me: price koto? 500 tk komaben?
31/12/26, 9:11 pm - Gadget Bazar: Dam 28500 tk vai. delivery 2-3 din er moddhe paben
31/12/26, 9:15 pm - Gadget Bazar: 64GB ta ache only, warranty 6 month
31/12/26, 9:20 pm - Gadget Bazar: Age 5 hajar taka advance bkash korun 01712345678 personal
31/12/26, 9:25 pm - Gadget Bazar: Delivery charge 150 tk lagbe ar delivery 7 din lagbe. return hobe na"""
PAYMENT = "Send Money to 01898765432 (bKash personal)\nAmount: 29,900 Tk\nName: Rakib Hasan"
PIECES = [{"kind": "listing", "text": LISTING}, {"kind": "chat", "text": CHAT}, {"kind": "payment", "text": PAYMENT}]


def got(piece, text, field):
    return [c.value for c in read(piece, text) if c.field == field]


@pytest.mark.parametrize("text,field,value", [
    ("Dam 1,250 tk", "price", 1250), ("দাম ১২৫০ টাকা", "price", 1250), ("Price 12.5 hajar taka", "price", 12500), ("মূল্য ২ লাখ টাকা", "price", 200_000), ("Tk. 950/-", "price", 950),
    ("ডেলিভারি চার্জ ৮০ টাকা", "delivery_fee", 80), ("Delivery charge 120 tk", "delivery_fee", 120), ("ডেলিভারি ফ্রি", "delivery_fee", 0), ("Agrim 500 taka den", "advance", 500), ("Customs fee 3000 tk", "extra_fee", 3000),
    ("2-3 din er moddhe delivery", "delivery_time", 3), ("আগামীকাল ডেলিভারি পাবেন", "delivery_time", 1), ("Delivery within 24 hours", "delivery_time", 1),
    ("6 month warranty", "warranty", 180), ("ওয়ারেন্টি নেই", "warranty", 0), ("no return", "returns", 0), ("৭ দিনের মধ্যে ফেরত", "returns", 7),
    ("ক্যাশ অন ডেলিভারি", "pay_when", "after"), ("COD nai, full payment age", "pay_when", "before"), ("advance lagbe na", "pay_when", "after"), ("আগে টাকা পাঠাতে হবে", "pay_when", "before"),
    ("8/128 GB, 256GB", "storage", 256), ("purano phone", "condition", "used"), ("master copy", "original", "copy"), ("Size: XL", "size", "xl"), ("iPhone 13 Pro Max", "model", "iphone 13 pro max"),
])
def test_reads_what_was_said(text, field, value):
    assert got("chat", text, field) == [value]


@pytest.mark.parametrize("text", ["Call 01712345678", "iPhone 13 available", "5000 mAh battery", "Order no 4821993312", "Since 2019", "Delivery 3 din"])
def test_ordinary_numbers_are_not_prices(text):
    assert not got("listing", text, "price") and not got("listing", text, "total")


def test_the_buyers_words_are_not_the_sellers_promises():
    assert [t.speaker for t in turns(CHAT)] == ["Me"] + ["Gadget Bazar"] * 4
    assert 500 not in got("chat", CHAT, "price")
    assert [c.value for c in read("chat", "Rima: 900 tk dibo\nShop BD: 1200 tk last", me="Rima") if c.field == "price"] == [1200]


def test_a_changed_deal_is_laid_out():
    r = compare(PIECES)
    wrong = {(f["code"], f["field"]) for f in r["findings"] if f["status"] == "mismatched"}
    assert {("asked_amount", "total"), ("pay_first", "pay_when"), ("delivery_slipped", "delivery_time"), ("warranty_less", "warranty"), ("returns_less", "returns"), ("item_changed", "storage"),
            ("payee_changed", "payee"), ("name_differs", "shop"), ("delivery_fee_changed", "delivery_fee")} <= wrong
    warranty = next(row for row in r["ledger"] if row["field"] == "warranty")["moments"]
    assert [(m["shown"], m["worse"]) for m in warranty] == [("1 year", False), ("6 months", True)]
    assert all(m["quote"] for f in r["findings"] if f["status"] == "mismatched" for m in f["seen"] if m["piece"] != "payment")


def test_an_honest_deal_is_not_accused():
    r = compare([{"kind": "listing", "text": "Cotton saree\nPrice 1200 tk, delivery charge 80 tk\nCash on delivery\n3 days return\nPage: Rong"},
                 {"kind": "chat", "text": "Rong: ji 1200 taka, delivery 80 tk. 2 din e delivery paben"},
                 {"kind": "payment", "amount": 1280, "name": "Rong Fashion"}])
    assert not [f for f in r["findings"] if f["status"] == "mismatched"]
    assert next(f for f in r["findings"] if f["code"] == "amount_fits")["seen"][1]["shown"] == "৳1,200 + ৳80"


def test_words_never_accuse():
    said = " ".join(x for row in [*TEXTS.values(), *MISSING.values()] for x in row).lower()
    for word in ("fraudster", "scammer", "is a scam", "fake", "প্রতারক", " safe", "নিরাপদ"):
        assert word not in said


def test_compare_answers_and_stores_nothing(api, db):
    r = api.post("/api/v1/deals/compare/", {"pieces": PIECES}, format="json")
    assert r.status_code == 200 and r["Cache-Control"] == "no-store" and r.data["pieces"] == ["listing", "chat", "payment"]
    assert not SharedCase.objects.exists()
    assert api.post("/api/v1/deals/compare/", {"pieces": [{"kind": "chat", "text": " "}]}, format="json").status_code == 400


# --- passport ---

SECRETS = ("01712345678", "01898765432", "Rakib", "Hasan", "1712345678")


def make(api, **more):
    r = api.post("/api/v1/deals/share/", {"pieces": PIECES, "quotes": True, "note": "Ami Md Karim Uddin, 01999888777", **more}, format="json")
    assert r.status_code == 201, r.data
    return r.data


def test_a_shared_deal_covers_private_details(api, db):
    d = make(api)
    text = json.dumps(api.post("/api/v1/deals/shared/", {"code": d["code"]}, format="json").json(), ensure_ascii=False)
    for secret in (*SECRETS, "01999888777", "Karim Uddin"):
        assert secret not in text, secret
    assert "017*****678" in text and "R****" in text
    row = SharedCase.objects.get()
    assert d["code"] not in (row.view_hash, row.owner_hash) and "log" not in api.post("/api/v1/deals/shared/", {"code": d["code"]}, format="json").json()
    from django.db import connection
    with connection.cursor() as c:
        c.execute("select data from deals_sharedcase")
        assert "warranty" not in c.fetchone()[0]  # encrypted at rest


def test_quotes_are_left_out_unless_chosen(api, db):
    d = make(api, quotes=False)
    r = api.post("/api/v1/deals/shared/", {"code": d["code"]}, format="json").json()
    assert not any(m["quote"] for f in r["findings"] for m in f["seen"]) and not any(m["quote"] for row in r["ledger"] for m in row["moments"])


def test_second_opinion_owner_view_and_closing(api, db):
    d = make(api)
    assert api.post("/api/v1/deals/shared/note/", {"code": d["code"], "about": "payee_changed", "mark": "stop", "name": "Apu", "text": "Call me"}, format="json").status_code == 200
    mine = api.post("/api/v1/deals/mine/", {"owner": d["owner"]}, format="json").json()
    assert mine["notes"][0]["mark"] == "stop" and [x["what"] for x in mine["log"]] == ["made", "answered"]
    assert api.post("/api/v1/deals/close/", {"owner": d["code"]}, format="json").status_code == 404  # the viewer's code cannot close it
    assert api.post("/api/v1/deals/close/", {"owner": d["owner"]}, format="json").status_code == 204
    assert api.post("/api/v1/deals/shared/", {"code": d["code"]}, format="json").status_code == 404


def test_a_link_ends_and_its_copy_is_deleted(api, db):
    d = make(api, hours=1)
    SharedCase.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
    assert api.post("/api/v1/deals/shared/", {"code": d["code"]}, format="json").status_code == 404
    assert api.post("/api/v1/deals/mine/", {"owner": d["owner"]}, format="json").status_code == 404
    apply_retention()
    assert not SharedCase.objects.exists()
    assert api.post("/api/v1/deals/mine/", {}, format="json").status_code == 404


# --- QR ---

def emv(name="RONG FASHION", amount="1280.00", phone="01712345678"):
    def tag(k, v):
        return f"{k}{len(v):02d}{v}"
    body = "000201" + tag("26", tag("00", "bd.wallet") + tag("01", phone)) + tag("53", "050") + tag("54", amount) + tag("59", name) + tag("60", "DHAKA") + "6304"
    return body + qr.crc16(body)


def picture_of(text):
    code = cv2.QRCodeEncoder.create().encode(text)
    big = cv2.copyMakeBorder(cv2.resize(code, None, fx=8, fy=8, interpolation=cv2.INTER_NEAREST), 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=255)
    buf = io.BytesIO()
    Image.fromarray(big).convert("RGB").save(buf, "PNG")
    buf.seek(0)
    buf.name = "qr.png"
    return buf


def test_qr_payment_code_is_shown_not_opened(api, db):
    r = api.post("/api/v1/deals/qr/", {"image": picture_of(emv())}, format="multipart")
    assert r.status_code == 200, r.data
    assert (r.data["kind"], r.data["name"], r.data["amount"], r.data["payee"], r.data["checksum"]) == ("payment", "RONG FASHION", 1280, "01712345678", True)


def test_a_changed_payment_code_is_noticed():
    changed = qr.read(emv().replace("RONG FASHION", "RONG FASHI0N"))
    assert changed["checksum"] is False and changed["warnings"]


def test_qr_link_is_checked_without_the_internet(api, db):
    r = api.post("/api/v1/deals/qr/", {"image": picture_of("https://bkash-offer.top/login")}, format="multipart")
    assert r.data["kind"] == "link" and any("imitates bKash" in w["title"] for w in r.data["warnings"])


def test_a_picture_without_a_code(api, db):
    buf = io.BytesIO()
    Image.new("RGB", (300, 300), "white").save(buf, "PNG")
    buf.seek(0)
    buf.name = "blank.png"
    assert api.post("/api/v1/deals/qr/", {"image": buf}, format="multipart").status_code == 400


# --- lookalike ---

def logo(colour, shape="circle", size=200):
    im = Image.new("RGB", (size, size), "white")
    d = ImageDraw.Draw(im)
    box = [size * .2, size * .2, size * .8, size * .8]
    d.ellipse(box, fill=colour) if shape == "circle" else d.polygon([(size / 2, size * .1), (size * .9, size * .9), (size * .1, size * .9)], fill=colour)
    d.rectangle([size * .45, size * .3, size * .55, size * .7], fill="white")
    return im


def test_same_look_different_address():
    r = lookalike.compare("Aarong", "Aar0ng", "facebook.com/aarong", "facebook.com/aarong.offer.bd", logo((180, 30, 60)), logo((178, 34, 62), size=90))
    assert r["result"] == "looks_alike"
    rows = {x["code"]: x for x in r["rows"]}
    assert rows["name"]["state"] == "close" and rows["name"]["shown_marks"] == [[3, 4]] and rows["logo"]["state"] == "close" and rows["address"]["state"] == "close"


def test_the_real_page_and_a_different_shop():
    assert lookalike.compare("Aarong", "Aarong", "https://www.facebook.com/aarong/", "facebook.com/aarong")["result"] == "same_page"
    r = lookalike.compare("Aarong", "Kazi Farms", "aarong.com", "kazifarms.com", logo((180, 30, 60)), logo((20, 120, 60), "triangle"))
    assert r["result"] == "different"
    assert "fake" not in json.dumps(r).lower()


def test_lookalike_needs_both_sides(api, db):
    assert api.post("/api/v1/deals/lookalike/", {"known_name": "Aarong"}, format="json").status_code == 400
    assert api.post("/api/v1/deals/lookalike/", {"known_name": "Aarong", "shown_name": "Aarong BD"}, format="json").data["result"] == "partly"


# --- voice ---

def test_voice_says_not_connected(api, db):
    f = io.BytesIO(b"OggS" + b"0" * 50)
    f.name = "note.ogg"
    r = api.post("/api/v1/deals/voice/", {"sound": f, "agree": "true"}, format="multipart")
    assert r.status_code == 400 and "not connected" in str(r.data["sound"]) and api.get("/api/v1/deals/voice/").data == {"connected": False}


def test_voice_needs_agreement_and_marks_unsure_words(api, db, monkeypatch, settings):
    from types import SimpleNamespace as N
    heard = [N(words=[N(word=" Dam", probability=.95), N(word=" 1200", probability=.4), N(word=" taka", probability=.9)])]
    monkeypatch.setattr(speech, "connected", lambda: True)
    monkeypatch.setattr(speech, "_model", lambda name: N(transcribe=lambda *a, **k: (iter(heard), N(duration=4, language="bn"))))

    def send(agree, data=b"OggS" + b"0" * 50):
        f = io.BytesIO(data)
        f.name = "note.ogg"
        return api.post("/api/v1/deals/voice/", {"sound": f, "agree": agree}, format="multipart")
    assert send("false").status_code == 400
    r = send("true")
    assert r.data["text"] == "Dam 1200 taka" and r.data["unsure"] == [[4, 8]]
    assert send("true", b"MZ not a sound").status_code == 400


# --- recovery and patterns ---

def test_recovery_guide(api, db):
    d = api.get("/api/v1/recovery/").json()
    assert {"bd", "in", "my", "sa", "ae"} <= {c["code"] for c in d["countries"]}
    assert all(o["url"].startswith("https://") for c in d["countries"] for o in c["offices"]) and "second scam" in d["warning"]["text"]


def story(key, body, title="Cheated", **more):
    return Story.objects.create(private_title=title, private_body=body, reporter_key=key, tracking_hash=f"{key}-{body[:20]}-{timezone.now().timestamp()}", **more)


def test_patterns_join_reports_from_different_people(api, db, staff):
    a = "Telegram group told me to like videos and deposit 2000 taka to unlock the bonus task, then the balance was frozen"
    story("p1", a)
    story("p2", a.replace("2000", "5000") + " and asked for tax. Number 01712345678")
    story("p3", "He sold me a phone on Facebook and took advance. Number 01712345678")
    story("p4", "My landlord kept the flat money and vanished from the office in Mirpur with every paper we signed")
    story("p5", "Same person twice about a bus ticket that never arrived at the station counter yesterday evening")
    story("p5", "Same person twice about a bus ticket that never arrived at the station counter yesterday evening")
    assert api.get("/api/v1/desk/patterns/").status_code in (401, 403)
    r = staff().get("/api/v1/desk/patterns/").json()["patterns"]
    assert len(r) == 1 and r[0]["people"] == 3 and r[0]["shared"] == ["017*****678"]
    assert "01712345678" not in json.dumps(r[0]["shared"])


def test_logo_hash_ignores_size():
    assert lookalike.logo_likeness(logo((10, 90, 200)), logo((10, 90, 200), size=640)) > 0.85
    assert np.isfinite(lookalike.logo_likeness(Image.new("RGB", (50, 50)), Image.new("RGB", (50, 50), "white")))
