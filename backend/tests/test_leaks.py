"""An unapproved number, face, NID or name never appears in a public API response, page or share picture.

A story full of private details is planted at every status, then every public address is read and searched.
The website renders only what these addresses return, so clean answers here mean clean page source too;
web/tests/leaks.sh repeats the search on the rendered pages of a running site.
"""
import io
import json
import re

import pytest
from PIL import Image, ImageDraw

from config.api_urls import urlpatterns
from stories import evidence, service
from stories.models import Comment, Story

SECRETS = {"phone": "01787654321", "nid": "1985269812345", "name": "Md. Rezaul Karim", "bn_name": "মোঃ সাইফুল ইসলাম", "email": "victim.person@example.org",
           "contact": "01999888777", "house": "House 14, Road 7"}
FORMS = {"01787654321", "1787654321", "০১৭৮৭৬৫৪৩২১", "1985269812345", "Rezaul", "সাইফুল", "victim.person", "01999888777", "1999888777", "Road 7"}
BODY = (f"His name is {SECRETS['name']} and {SECRETS['bn_name']}. He used {SECRETS['phone']} and ০১৭৮৭৬৫৪৩২১. NID {SECRETS['nid']}. He lives at {SECRETS['house']}. "
        f"Write to {SECRETS['email']}. He asked me for an advance and I paid.")


def face():
    im = Image.new("RGB", (400, 300), (250, 250, 250))
    ImageDraw.Draw(im).ellipse([100, 80, 200, 200], fill=(201, 77, 13))  # the colour we search for
    buf = io.BytesIO()
    im.save(buf, "PNG")
    buf.seek(0)
    buf.name = "face.png"
    return buf


@pytest.fixture
def planted(api, seeded):
    def plant(publish):
        r = api.post("/api/v1/stories/", {"title": f"Cheated by {SECRETS['name']} {SECRETS['phone']}", "body": BODY, "identifiers": SECRETS["phone"], "agree": True,
                                          "reporter_contact": SECRETS["contact"], "images": [face()], "scam_type": "fake-facebook-shop", "district": "dhaka"}, format="multipart")
        assert r.status_code == 201, r.data
        s = Story.objects.latest("pk")
        for e in s.evidence.all():
            e.boxes = [[90, 70, 120, 140, "face"]]
            e.save()
        api.post(f"/api/v1/stories/{s.public_id}/comments/", {"text": f"I know him: {BODY}"}, format="json")
        if publish:
            from tests.test_stories import ready
            service.publish(ready(s), None)
            Comment.objects.create(story=s, private_body=BODY, public_body=service.redact(BODY), status="approved", sender_key="x")
            Comment.objects.create(story=s, private_body=BODY, public_body="unapproved words", sender_key="y")
        return s
    return plant


def public_answers(api, story):
    """Every GET address outside the staff area, with real IDs filled in."""
    ids = {"<str:public_id>": story.public_id, "<slug:slug>": "fake-facebook-shop", "<int:pk>": str(story.pk)}
    for p in urlpatterns:
        path = str(p.pattern)
        if path.startswith(("desk/", "auth/")):
            continue
        for k, v in ids.items():
            path = path.replace(k, v)
        r = api.get("/api/v1/" + path)
        assert r.status_code < 500, path
        yield path, r.content.decode("utf-8", "replace") if not r.streaming else ""
    for q in FORMS | {"Rezaul Karim"}:
        for path in ("search/", "stories/", "cases/"):
            r = api.get("/api/v1/" + path, {"q": q})
            yield f"{path}?q", json.dumps({k: v for k, v in r.json().items() if k != "query"}, ensure_ascii=False) if r.status_code == 200 else ""


def assert_clean(where, text):
    for secret in FORMS:
        assert secret not in text, f"{secret} leaked in {where}"


@pytest.mark.parametrize("publish", [False, True])
def test_no_public_address_leaks(api, planted, publish):
    story = planted(publish)
    seen = 0
    for path, text in public_answers(api, story):
        assert_clean(path, text)
        seen += 1
    assert seen > 10
    if publish:
        page = api.get(f"/api/v1/stories/{story.public_id}/")
        assert page.status_code == 200 and "[number hidden]" in page.data["body"] and "[name hidden]" in page.data["body"]
        assert page.data["images"] == [] and page.data["reported"] == []
        assert "unapproved words" not in str(api.get(f"/api/v1/stories/{story.public_id}/comments/").data)
    else:
        assert api.get(f"/api/v1/stories/{story.public_id}/").status_code == 404


def test_public_serializers_never_name_a_private_field():
    from rest_framework import serializers

    from stories import api as module
    private = re.compile(r"private_|reporter_|_hash|_key|review_flags|original")
    allowed = {("NewStory", "reporter_contact"), ("TrackStatus", "note"), ("TrackStatus", "title")}  # sent by, or shown only to, the writer
    for name, cls in vars(module).items():
        if isinstance(cls, type) and issubclass(cls, serializers.BaseSerializer) and cls.__module__ == module.__name__:
            for field, f in cls().fields.items() if hasattr(cls, "_declared_fields") else ():
                if (name, field) not in allowed:
                    assert not private.search(field) and not private.search(str(getattr(f, "source", "") or "")), f"{name}.{field}"


def test_an_approved_picture_hides_the_face(api, planted):
    story = planted(True)
    row = story.evidence.get()
    evidence.approve(row)
    row.refresh_from_db()
    with Image.open(row.public_image.open("rb")) as im:
        reds = sum(n for n, (r, g, b) in im.convert("RGB").getcolors(1 << 20) if abs(r - 201) < 40 and abs(g - 77) < 40 and b < 60)
    assert reds == 0
    assert row.original.name not in str(api.get(f"/api/v1/stories/{story.public_id}/").data)


def test_share_picture_uses_the_public_title(api, planted, monkeypatch):
    from core import cards
    drawn = []
    real = cards.draw_block
    monkeypatch.setattr(cards, "draw_block", lambda im, xy, text, *a, **k: (drawn.append(text), real(im, xy, text, *a, **k))[1])
    story = planted(True)
    assert api.get(f"/share/story/{story.public_id}.png").status_code == 200
    assert drawn
    assert_clean("share picture", " ".join(drawn))


def test_files_folder_has_no_unapproved_picture(planted, settings):
    from pathlib import Path
    planted(True)
    assert not [p for p in Path(settings.MEDIA_ROOT).rglob("*") if p.is_file()]
