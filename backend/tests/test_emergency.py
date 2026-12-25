import io
import json
from pathlib import Path

import pypdfium2
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from core.seed.emergency import CHOICES, STEPS
from scams import papers
from scams.models import EmergencyContact

FACTS = {"name": "Sample Person", "station": "Mirpur", "district": "dhaka", "date": "2026-12-24", "time": "14:30", "contact_way": "phone",
         "payment_method": "bkash", "amount": 118500, "transaction_ids": "SAMPLE123", "used": "01000000000", "what": "They asked for a code <b>and</b> I gave it."}


def picture(size=(300, 200)):
    buf = io.BytesIO()
    Image.new("RGB", size, "#5B3F8C").save(buf, "PNG")
    return SimpleUploadedFile("proof.png", buf.getvalue(), "image/png")


def pdf_text(data):
    doc = pypdfium2.PdfDocument(data)
    return len(doc), "\n".join(page.get_textpage().get_text_range() for page in doc)


def test_every_way_of_paying_has_ordered_steps_in_both_languages(api, seeded):
    d = api.get("/api/v1/emergency/").data
    steps = {s["slug"]: s for s in d["steps"]}
    assert len(d["choices"]) == len(CHOICES) and len(steps) == len(STEPS)
    for c in d["choices"]:
        assert all(slug in steps for slug in c["steps"])
        order = c["steps"]
        assert "save" in order and order.index("save") < order.index("police") < order.index("later") and order[0] not in ("save", "police")
        if c["payment_method"] in ("bkash", "nagad", "rocket"):
            assert [k["number"] for k in d["contacts"] if k["payment_method"] == c["payment_method"]]
    assert all(s["title_bn"] and all(x["text_bn"] for x in s["do"]) for s in d["steps"])


def test_the_phone_app_carries_the_same_steps_and_numbers(api, seeded):
    # If this fails after a change to the steps: cd mobile && npm run emergency
    kept = json.loads((Path(__file__).parents[2] / "mobile/src/data/emergency.json").read_text("utf8"))
    assert kept == json.loads(api.get("/api/v1/emergency/").content)


def test_contacts_say_when_they_were_checked(api, seeded):
    rows = {c["number"]: c for c in api.get("/api/v1/emergency/").data["contacts"]}
    assert {"999", "16247", "16167", "16236", "01320000888", "01320010146", "01320010147", "01320010148"} <= rows.keys()
    assert rows["01320010146"]["checked"] is None  # not found on an official page, and the page says so
    assert rows["16247"]["checked"] and rows["16247"]["source_url"].startswith("https://www.bkash.com")
    EmergencyContact.objects.filter(number="16247").update(checked_at="2027-01-02")
    assert {c["number"]: c for c in api.get("/api/v1/emergency/").data["contacts"]}["16247"]["checked"] == "2027-01-02"


def test_the_draft_is_written_in_both_languages(api, seeded):
    r = api.post("/api/v1/emergency/draft/", FACTS, format="json")
    en, bn = r.data["en"], r.data["bn"]
    assert "Mirpur Police Station, Dhaka" in en and "24 December 2026 at about 2:30 pm" in en and "1,18,500 taka by bKash. Transaction ID: SAMPLE123" in en
    assert "Mirpur থানা, ঢাকা" in bn and "২৪ ডিসেম্বর ২০২৬ তারিখ আনুমানিক দুপুর ২:৩০" in bn and "বিকাশের মাধ্যমে ১,১৮,৫০০ টাকা" in bn
    assert FACTS["what"] in en and FACTS["what"] in bn
    assert "NID number: ...." in en and r["Cache-Control"] == "no-store"
    assert "cannot identify" in en and "scammer" not in en.lower()


def test_an_empty_draft_leaves_lines_to_fill_in(api, seeded):
    r = api.post("/api/v1/emergency/draft/", {}, format="json")
    assert r.status_code == 200 and r.data["en"].count(papers.BLANK) >= 9 and r.data["bn"].count(papers.BLANK) >= 9


def test_the_draft_never_asks_for_an_nid(api, seeded):
    api.post("/api/v1/emergency/draft/", {"nid": "1234567890123"}, format="json")
    assert "1234567890123" not in api.post("/api/v1/emergency/draft/", {"nid": "1234567890123"}, format="json").content.decode()


def test_the_pack_is_a_pdf_and_nothing_is_kept(api, seeded, settings):
    from pathlib import Path
    r = api.post("/api/v1/emergency/pack/", {
        **FACTS, "draft_en": "My own edited words", "draft_bn": "বরাবর অফিসার ইনচার্জ", "images": [picture(), picture((200, 900))],
        "timeline": json.dumps([{"when": "2:30 pm", "text": "He called"}, {"when": "2:41 pm", "text": "I read out the code"}])}, format="multipart")
    assert r.status_code == 200 and r["Content-Type"] == "application/pdf" and r["Cache-Control"] == "no-store"
    pages, text = pdf_text(r.content)
    assert pages >= 4
    for words in ("He called", "I read out the code", "My own edited words", "SHA-256", "ScamGuard is not the police", "1,18,500"):
        assert words in text, words
    kept = [p for root in (settings.MEDIA_ROOT, settings.MEDIA_ROOT.parent / "private") for p in Path(root).rglob("*") if p.is_file()]
    assert kept == []


@pytest.mark.parametrize("bad", ['<img src="http://127.0.0.1:8000/x.png"/>', "<font name='nope'>x</font>", "&lt; & <", "a" * 5000, "ব" * 2000])
def test_typed_text_cannot_break_or_steer_the_pdf(api, seeded, bad):
    r = api.post("/api/v1/emergency/pack/", {"what": bad, "used": bad[:600], "draft_en": bad, "name": bad[:100]}, format="multipart")
    assert r.status_code == 200 and r.content.startswith(b"%PDF")


def test_the_pack_refuses_what_is_not_a_picture_or_timeline(api, seeded):
    fake = SimpleUploadedFile("proof.png", b"%PDF-1.4 not a picture", "image/png")
    assert "images" in api.post("/api/v1/emergency/pack/", {"images": [fake]}, format="multipart").data
    for bad in ("{", '{"a":1}', '[{"when":"x"}]', "5"):
        assert "timeline" in api.post("/api/v1/emergency/pack/", {"timeline": bad}, format="multipart").data
    assert api.post("/api/v1/emergency/pack/", {"images": [picture() for _ in range(9)]}, format="multipart").status_code == 400


def test_taka_and_time_words():
    assert [papers.lakh(n) for n in (5, 999, 1000, 118500, 12345678)] == ["5", "999", "1,000", "1,18,500", "1,23,45,678"]
