import io
from datetime import timedelta

import numpy as np
import pytest
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from checker import ocr
from core.crypto import decrypt_bytes
from core.models import ModerationAction
from core.tasks import apply_retention
from scams.models import IdentifierReport
from stories import evidence, service
from stories.models import Comment, Story

BODY = "Someone from a page called me and asked for an advance. I paid from my wallet and then they blocked me the same evening."


def png(im=None, **kw):
    buf = io.BytesIO()
    (im or Image.new("RGB", (400, 300), "white")).save(buf, "PNG", **kw)
    buf.seek(0)
    buf.name = "proof.png"
    return buf


def send(api, status=201, **kw):
    r = api.post("/api/v1/stories/", {"title": "They took my advance", "body": BODY, "agree": True, **kw}, format="multipart")
    assert r.status_code == status, r.data
    return r.data


def ready(story):
    from scams.models import ScamType
    story.scam_type = ScamType.objects.first()
    story.save()
    story.steps.all().delete()
    story.steps.create(order=0, public_text="They called me", trick="trust")
    story.steps.create(order=1, public_text="They asked for money", trick="small_yes", could_stop=True, stop_tip="Pay on delivery.")
    return story


def track(api, token, status=200, **kw):
    r = api.post("/api/v1/stories/track/", {"token": token, **kw}, format="json")
    assert r.status_code == status
    return r.data


def test_anonymous_story_from_sending_to_public(api, seeded, staff):
    token = send(api, scam_type="fake-facebook-shop", district="dhaka", amount_lost=1500)["token"]
    assert track(api, token)["status"] == "received"
    assert api.get("/api/v1/stories/").data["count"] == 0
    mod, story = staff(), Story.objects.get()
    assert story.tracking_hash != token
    url = f"/api/v1/desk/stories/{story.public_id}/"
    assert mod.get(url).data["private_title"] == "They took my advance"
    assert mod.post(url + "decide/", {"action": "review"}, format="json").status_code == 200
    assert track(api, token)["status"] == "in_review"
    r = mod.patch(url, {"steps": [{"text": "They asked for an advance", "trick": "small_yes", "could_stop": True, "stop_tip": "Pay on delivery."},
                                  {"text": "They blocked me", "trick": "none", "could_stop": False}]}, format="json")
    assert r.status_code == 200, r.data
    assert mod.post(url + "decide/", {"action": "publish"}, format="json").status_code == 200
    seen = track(api, token)
    assert seen["status"] == "published" and seen["id"] == story.public_id
    page = api.get(f"/api/v1/stories/{story.public_id}/").data
    assert page["steps"][0]["could_stop"] and page["steps"][0]["trick_name"] == "Started small" and page["name"] == ""
    assert api.get("/api/v1/stories/?type=fake-facebook-shop&district=dhaka").data["count"] == 1
    assert api.get("/api/v1/stories/?type=sim-swap").data["count"] == 0
    assert list(ModerationAction.objects.values_list("action", flat=True))[:1] == ["published"]


def test_moderator_can_ask_and_the_writer_can_answer(api, seeded, staff):
    token = send(api)["token"]
    url = f"/api/v1/desk/stories/{Story.objects.get().public_id}/decide/"
    assert staff().post(url, {"action": "ask"}, format="json").status_code == 400, "a reason is required"
    api_mod = staff("admin")
    assert api_mod.post(url, {"action": "ask", "note": "Which month was it?"}, format="json").status_code == 200
    assert track(api, token)["note"] == "Which month was it?"
    assert track(api, token, answer="In March")["status"] == "in_review"
    assert Story.objects.get().reporter_answer == "In March"


def test_not_published_without_a_timeline(api, seeded, staff):
    send(api)
    story = Story.objects.get()
    story.steps.all().delete()
    r = staff().post(f"/api/v1/desk/stories/{story.public_id}/decide/", {"action": "publish"}, format="json")
    assert r.status_code == 400 and "Choose a scam type." in r.data["detail"]


def test_withdraw_erases_everything(api, seeded):
    token = send(api, images=[png()], reporter_contact="me@example.org", identifiers="01700000001")["token"]
    assert track(api, token, withdraw=True)["status"] == "withdrawn"
    s = Story.objects.get()
    assert s.private_body == "[erased]" and s.reporter_contact == "" and s.public_body == "" and not s.evidence.first().original
    assert not IdentifierReport.objects.exists()


def test_wrong_tracking_code(api, seeded):
    track(api, "nope", 400)


@pytest.mark.parametrize("bad", [{"agree": False}, {"body": "short"}, {"website": "http://bot.example"}, {"display_name": "01712345678"},
                                 {"video_url": "https://evil.example/x"}, {"incident_date": "2999-01-01"}, {"amount_lost": -5}])
def test_form_errors(api, seeded, bad):
    assert next(iter(bad)) in send(api, 400, **bad)


def test_six_stories_an_hour(api, seeded):
    for _ in range(6):
        send(api)
    assert api.post("/api/v1/stories/", {}, format="multipart").status_code == 429


def test_same_happened_to_me_links_stories_and_counts_people_once(api, seeded, make_user):
    from rest_framework.test import APIClient
    send(api)
    first = ready(Story.objects.get())
    service.publish(first, None)
    other = APIClient()
    other.force_authenticate(make_user("tania"))
    other.post(f"/api/v1/stories/{first.public_id}/react/", {"kind": "same", "on": True}, format="json")
    assert api.get(f"/api/v1/stories/{first.public_id}/").data["people"] == 2
    send(other, same_as=first.public_id)
    second = ready(Story.objects.exclude(pk=first.pk).get())
    service.publish(second, None)
    page = api.get(f"/api/v1/stories/{second.public_id}/").data
    assert page["people"] == 2 and page["cluster_stories"] == 2 and page["related"][0]["id"] == first.public_id
    counts = other.post(f"/api/v1/stories/{first.public_id}/react/", {"kind": "same", "on": False}, format="json").data
    assert counts["same"] == 0


def test_reaction_counts_once(api, seeded):
    send(api)
    s = ready(Story.objects.get())
    service.publish(s, None)
    for _ in range(3):
        r = api.post(f"/api/v1/stories/{s.public_id}/react/", {"kind": "strong", "on": True}, format="json")
    assert r.data["strong"] == 1 and api.get(f"/api/v1/stories/{s.public_id}/").data["mine"] == ["strong"]


def test_comments_wait_for_a_moderator_and_recovery_offers_are_flagged(api, seeded, staff):
    send(api)
    s = ready(Story.objects.get())
    service.publish(s, None)
    url = f"/api/v1/stories/{s.public_id}/comments/"
    assert api.post(url, {"text": "I got my money back! Contact this hacker on Telegram 01700000001 to recover yours"}, format="json").status_code == 202
    assert api.post(url, {"text": "Stay strong"}, format="json").status_code == 202
    assert api.get(url).data["count"] == 0
    bad, good = Comment.objects.order_by("pk")
    assert "May be a recovery scam" in bad.review_flags and "01700000001" not in bad.public_body
    mod = staff()
    assert mod.post(f"/api/v1/desk/comments/{good.pk}/", {"approve": True}, format="json").status_code == 204
    assert mod.post(f"/api/v1/desk/comments/{bad.pk}/", {"approve": False}, format="json").status_code == 204
    assert [c["text"] for c in api.get(url).data["results"]] == ["Stay strong"]


# --- pictures ---

def test_location_data_is_removed_and_the_file_is_encrypted(api, seeded):
    im = Image.new("RGB", (300, 200), "white")
    exif = im.getexif()
    exif.get_ifd(0x8825)[2] = (23.0, 48.0, 0.0)
    exif[0x010F] = "SECRETPHONE"
    send(api, images=[png(im, exif=exif)])
    row = Story.objects.get().evidence.get()
    raw = row.original.open("rb").read()
    assert b"SECRETPHONE" not in raw and b"PNG" not in raw[:10]
    clean = Image.open(io.BytesIO(decrypt_bytes(raw)))
    assert not clean.getexif() and not clean.info


@pytest.mark.skipif("eng" not in ocr.languages(), reason="Tesseract is not installed")
def test_numbers_in_a_picture_are_covered():
    im = Image.new("RGB", (900, 260), "white")
    ImageDraw.Draw(im).multiline_text((30, 40), "Send money to 01712345678\nThank you very much", fill="black", font=ImageFont.load_default(44), spacing=24)
    boxes = evidence.find_boxes(im)
    assert [b[4] for b in boxes] == ["phone"]
    hidden = evidence.paint(im, boxes)
    assert "01712345678" not in ocr.read_text(hidden).replace(" ", "") and "Thank you" in ocr.read_text(hidden)


def test_boxes_are_solid():
    im = Image.effect_noise((200, 100), 80).convert("RGB")
    out = np.asarray(evidence.paint(im, [[10, 10, 50, 30, "face"]]))
    assert len(np.unique(out[10:40, 10:60].reshape(-1, 3), axis=0)) == 1


def test_detected_faces_become_boxes(monkeypatch):
    class Finder:
        def detectMultiScale(self, *a, **k):
            return [(50, 60, 40, 40)]
    monkeypatch.setattr(evidence, "_faces", lambda name: Finder())
    boxes = evidence.clean_boxes(evidence.find_faces(Image.new("RGB", (400, 300), "white")), 400, 300)
    assert any(b[4] == "face" and b[0] <= 50 and b[0] + b[2] >= 90 for b in boxes)


def test_picture_is_public_only_after_approval(api, seeded, staff):
    send(api, images=[png()])
    s = ready(Story.objects.get())
    service.publish(s, None)
    url = f"/api/v1/stories/{s.public_id}/"
    assert api.get(url).data["images"] == []
    mod, row = staff(), s.evidence.get()
    r = mod.patch(f"/api/v1/desk/evidence/{row.pk}/", {"boxes": [[10, 10, 900, 20, "face"]], "approved": True}, format="json")
    assert r.data["boxes"] == [["10", "10", "390", "20", "face"]]
    images = api.get(url).data["images"]
    assert len(images) == 1 and api.get(images[0]["url"]).status_code == 200
    mod.patch(f"/api/v1/desk/evidence/{row.pk}/", {"boxes": []}, format="json")
    assert api.get(url).data["images"] == [], "changed boxes need a new approval"
    assert api.get(images[0]["url"]).status_code == 404, "the old file is gone too"


@pytest.mark.parametrize("path", ["../config/settings.py", "..%2f..%2f.env", "evidence/", "/etc/passwd", "C:/Windows/win.ini"])
def test_picture_address_serves_only_pictures(api, path):
    assert api.get(f"/media/{path}").status_code == 404


def test_first_draft_of_a_timeline():
    steps = service.draft_steps("He said he was from the bank. A code came and he asked for it. Then my money was gone.")
    assert [s["trick"] for s in steps] == ["authority", "code", "none"] and [s["could_stop"] for s in steps] == [False, True, False]
    assert [s["trick"] for s in service.draft_steps("একজন নগদ অফিস থেকে ফোন করলেন। আমাকে কোডটা বলতে বললেন।")] == ["authority", "code"]


def test_staff_picture_links_expire_and_need_a_role(api, seeded, staff, monkeypatch):
    send(api, images=[png()])
    row = Story.objects.get().evidence.get()
    link = f"/api/v1/desk/evidence/view/{evidence.signed(row, 'original')}/"
    assert api.get(link).status_code in (401, 403)
    assert staff("analyst").get(link).status_code == 403
    mod = staff()
    r = mod.get(link)
    assert r.status_code == 200 and "no-store" in r["Cache-Control"]
    assert ModerationAction.objects.filter(action="viewed original picture").exists()
    monkeypatch.setattr(evidence, "LINK_SECONDS", -1)
    assert mod.get(link).status_code == 404


def test_fake_pictures_are_refused(api, seeded):
    f = io.BytesIO(b"<script>alert(1)</script>")
    f.name = "x.png"
    assert "images" in send(api, 400, images=[f])
    assert not Story.objects.exists(), "nothing half-saved"


def test_virus_scan_hook(monkeypatch, api, seeded):
    monkeypatch.setattr(evidence, "scan", lambda data: "infected")
    assert "virus" in str(send(api, 400, images=[png()])["images"])


# --- abuse and retention ---

def test_repeated_reports_are_flagged(api, seeded, make_user):
    from rest_framework.test import APIClient
    for i in range(5):
        c = APIClient()
        c.force_authenticate(make_user(f"p{i}"))
        send(c, identifiers="01700000001")
    last = IdentifierReport.objects.latest("pk")
    assert "5 reports in 24 hours" in last.suspicious and "Same text as" in last.suspicious
    assert any("Nearly the same text" in f for f in Story.objects.latest("pk").review_flags)


def test_retention(api, seeded):
    send(api, reporter_contact="me@example.org", images=[png()])
    s = ready(Story.objects.get())
    service.publish(s, None)
    old = timezone.now() - timedelta(days=200)
    Story.objects.update(created_at=old, published_at=old)
    apply_retention()
    s.refresh_from_db()
    assert s.reporter_contact == "" and not s.evidence.get().original and s.status == "published"


def test_samples_are_labelled_and_removed_with_one_command(api, seeded):
    from django.core.management import call_command
    call_command("seed", samples=True, verbosity=0)
    call_command("seed", samples=True, verbosity=0)
    rows = api.get("/api/v1/stories/").data
    assert rows["count"] == 6 and all(r["is_sample"] for r in rows["results"])
    call_command("remove_samples", verbosity=0)
    assert not Story.objects.exists() and api.get("/api/v1/stories/").data["count"] == 0
