"""Lessons, simulator, posters, alerts and family guardian."""
import json
from datetime import timedelta

import pypdfium2
import pytest
from django.core import mail
from django.utils import timezone

from core.contrast import DEFAULT_THEME
from core.models import District, ModerationAction, SiteSetting
from core.seed.learning import LESSONS, SCENARIOS
from core.tasks import apply_retention
from core.text import extract
from engage import deliver, tasks
from engage.models import Alert, GuardianPair, GuardianQuestion, Subscription
from scams.models import ScamType
from stories.models import TRICKS

A = "/api/v1/"
PUSH = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "keys": {"p256dh": "k1", "auth": "k2"}}
OTP = "bKash office theke bolchi. Apnar account bondho hoye jabe, OTP ta bolen"


@pytest.fixture
def mailing(settings):
    settings.EMAIL_HOST = "smtp.example.test"


@pytest.fixture
def pushed(monkeypatch, settings):
    settings.VAPID_PRIVATE_KEY = settings.VAPID_PUBLIC_KEY = "key"
    sent = []
    monkeypatch.setattr(deliver, "web_push", lambda *a: sent.append(a) or "sent")
    return sent


# --- Learning ---------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("scene", SCENARIOS, ids=lambda s: s[0])
def test_every_chat_can_be_finished_and_teaches_a_trick(scene):
    nodes, seen = scene[6], set()

    def walk(key, path):
        assert key in nodes and key not in path
        seen.add(key)
        node = nodes[key]
        if "end" in node:
            assert node["end"] in ("safe", "lost") and node["says"] and node["lesson"]
            return {node["end"]}
        assert len(node["replies"]) >= 2 and node["why"] and node["trick"] in TRICKS and node["trick"] != "none"
        return set().union(*(walk(r["to"], [*path, key]) for r in node["replies"]))
    assert walk("start", []) == {"safe", "lost"}
    assert seen == set(nodes)
    assert not [f for f in extract(json.dumps(nodes, ensure_ascii=False)) if f[0] == "phone"], "no number anyone could call"


def test_lessons_and_chats_are_served(api, seeded):
    page = api.get(A + "learn/").data
    assert len(page["chats"]) >= 6 and len(page["lessons"]) == len(LESSONS)
    for x in page["chats"]:
        chat = api.get(f"{A}learn/chats/{x['slug']}/").data
        assert chat["scam_type"] and chat["steps"]["start"]["trick"]
    for x in page["lessons"]:
        lesson = api.get(f"{A}learn/lessons/{x['slug']}/").data
        assert all(0 <= q["answer"] < len(q["options"]) for q in lesson["quiz"])
    assert api.get(A + "learn/lessons/nothing/").status_code == 404


def test_posters(client, seeded):
    r = client.get("/share/poster/shop-bn.pdf")
    doc = pypdfium2.PdfDocument(r.content)
    assert r["Content-Type"] == "application/pdf" and len(doc) == 1
    assert "16247" in doc[0].get_textpage().get_text_range()
    assert client.get("/share/poster/mosque-en.png").content.startswith(b"\x89PNG")
    assert client.get("/share/poster/office-en.pdf").status_code == 404
    assert client.get("/share/poster/shop-fr.pdf").status_code == 404


# --- Alerts -----------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("url,ok", [
    ("https://fcm.googleapis.com/fcm/send/x", True), ("https://wns2-pn1p.notify.windows.com/w/?t=1", True), ("https://web.push.apple.com/x", True),
    ("http://fcm.googleapis.com/x", False), ("https://127.0.0.1/x", False), ("https://fcm.googleapis.com.evil.example/x", False),
    ("https://evilnotify.windows.com.example/x", False), ("https://user@fcm.googleapis.com/x", False), ("https://fcm.googleapis.com:8443/x", False), ("nonsense", False)])
def test_push_goes_only_to_real_push_services(url, ok):
    assert deliver.push_host_ok(url) is ok


def test_web_push_needs_a_contact_and_never_breaks_the_rest(settings):
    settings.VAPID_PRIVATE_KEY, settings.VAPID_PUBLIC_KEY, settings.VAPID_CONTACT, settings.PUBLIC_URL = "nonsense", "x", "", "http://localhost:3000"
    assert not deliver.connected()["web"]
    settings.VAPID_CONTACT = "desk@example.org"
    assert deliver.connected()["web"] and deliver.push_contact() == "mailto:desk@example.org"
    assert deliver.web_push(json.dumps({**PUSH, "keys": {"p256dh": "AAAA", "auth": "AAAA"}}), "T", "B", "/") == "failed"


def test_email_needs_a_confirmed_link(api, seeded, mailing):
    send = {"channel": "email", "address": "Rima@Example.org", "scam_types": ["fake-job-task"]}
    r = api.post(A + "alerts/subscribe/", send, format="json")
    assert r.status_code == 201 and r.data == {"token": "", "confirmed": False}
    api.post(A + "alerts/subscribe/", send, format="json")
    assert len(mail.outbox) == 1, "the form cannot be used to flood somebody's inbox"
    row = Subscription.objects.get()
    assert not row.confirmed and row.address == "rima@example.org"
    token = mail.outbox[0].body.split("manage#")[1].split()[0]
    assert api.post(A + "alerts/manage/", {"token": token, "action": "confirm"}, format="json").data["scam_types"] == ["fake-job-task"]
    # Somebody else sending the form again changes nothing once it is confirmed.
    api.post(A + "alerts/subscribe/", {**send, "scam_types": []}, format="json")
    row.refresh_from_db()
    assert row.confirmed and [t.slug for t in row.scam_types.all()] == ["fake-job-task"]
    assert api.post(f"{A}alerts/stop/?token={token}").status_code == 204
    assert not Subscription.objects.exists()
    assert api.post(A + "alerts/manage/", {"token": token, "action": "read"}, format="json").status_code == 400


def test_email_says_when_it_is_not_connected(api, seeded):
    r = api.post(A + "alerts/subscribe/", {"channel": "email", "address": "a@example.org"}, format="json")
    assert r.status_code == 400 and "not connected" in str(r.data) and not Subscription.objects.exists()
    assert api.get(A + "alerts/").data["channels"] == {"email": False, "web": False, "telegram": ""}


def test_bad_addresses_are_refused(api, seeded):
    inside = json.dumps({**PUSH, "endpoint": "https://169.254.169.254/latest"})
    for channel, address in (("web", inside), ("web", "{}"), ("app", "ExponentPushToken[]"), ("app", "hello")):
        assert api.post(A + "alerts/subscribe/", {"channel": channel, "address": address}, format="json").status_code == 400


def test_only_an_admin_sends_an_urgent_alert(api, seeded, staff, pushed, django_capture_on_commit_callbacks):
    api.post(A + "alerts/subscribe/", {"channel": "web", "address": json.dumps(PUSH), "districts": ["sylhet"]}, format="json")
    editor, admin = staff("editor"), staff("admin")
    new = editor.post(A + "desk/alerts/", {"title": "New courier trick", "body": "Callers ask for a fee.", "urgent": True, "district": "dhaka"}, format="json").data
    assert editor.post(f"{A}desk/alerts/{new['id']}/send/").status_code == 403
    assert not pushed and api.get(A + "alerts/").data["alerts"] == [] and api.get(A + "site/").data["urgent"] is None
    assert staff("moderator").get(A + "desk/alerts/").status_code == 403
    with django_capture_on_commit_callbacks(execute=True) as ran:
        sent = admin.post(f"{A}desk/alerts/{new['id']}/send/")
    assert len(ran) == 1
    assert sent.data["status"] == "sent"
    assert not pushed, "Sylhet follower does not get a Dhaka alert"
    assert api.get(A + "site/").data["urgent"]["title"] == "New courier trick"
    assert editor.patch(f"{A}desk/alerts/{new['id']}/", {"title": "x"}, format="json").status_code == 404
    assert ModerationAction.objects.filter(action="sent urgent alert").count() == 1
    everyone = admin.post(A + "desk/alerts/", {"title": "For all", "body": "Text", "urgent": True}, format="json").data
    with django_capture_on_commit_callbacks(execute=True):
        admin.post(f"{A}desk/alerts/{everyone['id']}/send/")
    assert [p[1] for p in pushed] == ["For all"]


def test_alerts_never_carry_personal_details(seeded, staff):
    r = staff("editor").post(A + "desk/alerts/", {"title": "Beware 01787654321", "body": "ok"}, format="json")
    assert r.status_code == 400


class Answer:
    def __init__(self, data):
        self.data = data

    def raise_for_status(self):
        pass

    def json(self):
        return {"data": self.data}


def test_phones_without_the_app_are_forgotten(seeded, monkeypatch):
    rows = [Subscription.objects.create(channel="app", address=f"ExponentPushToken[{n * 12}]", address_key=n, token_hash=n, confirmed=True) for n in "abc"]

    def post(url, json, timeout):
        if url.endswith("/send"):
            return Answer([{"status": "ok", "id": "t-a"}, {"status": "ok", "id": "t-b"}, {"status": "error", "details": {"error": "DeviceNotRegistered"}}])
        return Answer({"t-a": {"status": "ok"}, "t-b": {"status": "error", "details": {"error": "DeviceNotRegistered"}}})
    monkeypatch.setattr(deliver.requests, "post", post)
    assert deliver.reach(rows, "T", "B", "/alerts") == {"app_sent": 2, "app_gone": 1}
    assert [r.address_key for r in Subscription.objects.all()] == ["a"]


def test_account_export_and_deletion_cover_alert_devices(api, django_user_model):
    user = django_user_model.objects.create_user("exporter", password="a-long-pass-9")
    Subscription.objects.create(user=user, channel="app", address="ExponentPushToken[abcdefghijkl]", address_key="k", token_hash="h", confirmed=True)
    api.force_authenticate(user)
    assert api.get("/api/v1/auth/account/").data["alert_devices"][0]["address"] == "ExponentPushToken[abcdefghijkl]"
    assert api.delete("/api/v1/auth/account/", {"password": "a-long-pass-9"}).status_code == 204
    assert not Subscription.objects.exists()


def test_following(seeded):
    row = Subscription.objects.create(channel="web", address="x", address_key="k", token_hash="h", keywords=["courier"])
    t, d = ScamType.objects.first(), District.objects.first()
    assert tasks.follows(row, scam_type=None, district=None, text="A COURIER asks")
    assert not tasks.follows(row, scam_type=t.pk, district=d.pk, text="other")
    row.districts.add(d)
    assert tasks.follows(row, scam_type=None, district=d.pk, text="other")


def test_digest_is_sent_once_and_only_with_news(seeded, mailing):
    row = Subscription.objects.create(channel="email", address="a@example.org", address_key="k", token_hash="h", confirmed=True)
    tasks.send_digests()
    assert not mail.outbox
    Alert.objects.create(title="Loan app threats", body="Do not pay.", status="sent", sent_at=timezone.now())
    tasks.send_digests()
    tasks.send_digests()
    assert len(mail.outbox) == 1 and "Loan app threats" in mail.outbox[0].body
    assert mail.outbox[0].extra_headers["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    row.refresh_from_db()
    assert row.digest_at


# --- Family guardian --------------------------------------------------------------------------------------------

@pytest.fixture
def family(make_user, seeded):
    from rest_framework.test import APIClient

    def person(name):
        c = APIClient()
        c.force_authenticate(make_user(name))
        return c
    return person("amma"), person("rafi")


def connect(amma, rafi):
    code = amma.post(A + "family/invite/").data["code"]
    return rafi.post(A + "family/join/", {"code": code, "agree": True}, format="json")


def test_both_people_have_to_say_yes(api, family):
    amma, rafi = family
    assert api.get(A + "family/").status_code in (401, 403)
    assert amma.post(A + "family/ask/", {"text": OTP}, format="json").status_code == 400
    code = amma.post(A + "family/invite/").data["code"]
    assert amma.post(A + "family/join/", {"code": code, "agree": True}, format="json").status_code == 400, "not with yourself"
    look = rafi.post(A + "family/join/", {"code": code}, format="json").data
    assert look == {"name": "amma", "joined": False} and not GuardianPair.objects.exclude(accepted_at=None).exists()
    assert rafi.post(A + "family/join/", {"code": code, "agree": True}, format="json").data["joined"]
    assert rafi.post(A + "family/join/", {"code": code, "agree": True}, format="json").status_code == 400, "a code works once"
    # The guardian cannot ask through amma, and sees nothing that was not sent.
    assert rafi.post(A + "family/ask/", {"text": OTP}, format="json").status_code == 400


def test_saying_yes_twice_keeps_one_link(family):
    amma, rafi = family
    connect(amma, rafi)
    assert connect(amma, rafi).data == {"name": "amma", "joined": True}
    assert GuardianPair.objects.count() == 1


def test_an_old_invitation_ends(family):
    amma, rafi = family
    code = amma.post(A + "family/invite/").data["code"]
    GuardianPair.objects.update(invited_until=timezone.now() - timedelta(minutes=1))
    assert rafi.post(A + "family/join/", {"code": code, "agree": True}, format="json").status_code == 400


def test_ask_and_answer(family, pushed, make_user):
    amma, rafi = family
    connect(amma, rafi)
    rafi.post(A + "alerts/subscribe/", {"channel": "web", "address": json.dumps(PUSH), "alerts": False}, format="json")
    asked = amma.post(A + "family/ask/", {"text": OTP}, format="json").data
    assert asked["asked"][0]["level"] in ("high", "careful") and asked["asked"][0]["answer"] == ""
    assert "OTP" not in str(pushed) and "amma asks" in pushed[0][1], "a notification never shows the message"
    q = rafi.get(A + "family/").data["to_answer"][0]
    assert q["text"] == OTP and q["name"] == "amma"
    assert amma.post(f"{A}family/answer/{q['id']}/", {"answer": "genuine"}, format="json").status_code == 404, "nobody answers their own question"
    rafi.post(f"{A}family/answer/{q['id']}/", {"answer": "fake", "note": "Do not call back"}, format="json")
    assert amma.get(A + "family/").data["asked"][0]["note"] == "Do not call back"
    from django.db import connection
    with connection.cursor() as c:
        c.execute("select text, note from engage_guardianquestion")
        assert "OTP" not in str(c.fetchall()), "encrypted in the database"
    outsider = make_user("other")
    rafi.force_authenticate(outsider)
    assert rafi.get(A + "family/").data["to_answer"] == []


def test_either_person_can_end_it_and_questions_expire(family):
    amma, rafi = family
    connect(amma, rafi)
    amma.post(A + "family/ask/", {"text": OTP}, format="json")
    GuardianQuestion.objects.update(created_at=timezone.now() - timedelta(days=31))
    apply_retention()
    assert not GuardianQuestion.objects.exists()
    amma.post(A + "family/ask/", {"text": OTP}, format="json")
    pair = rafi.get(A + "family/").data["wards"][0]["id"]
    assert rafi.delete(f"{A}family/{pair}/").status_code == 204
    assert not GuardianQuestion.objects.exists() and amma.get(A + "family/").data["guardians"] == []


# --- Look and homepage ------------------------------------------------------------------------------------------

def test_unreadable_colours_are_refused(api, seeded, staff):
    admin = staff("admin")
    assert staff("editor").get(A + "desk/look/").status_code == 403
    bad = {**DEFAULT_THEME, "light": {**DEFAULT_THEME["light"], "ink": "#C9D6CF"}}
    r = admin.post(A + "desk/look/", {"theme": bad}, format="json")
    assert r.status_code == 400 and api.get(A + "site/").data["theme"]["light"]["ink"] == DEFAULT_THEME["light"]["ink"]
    good = {**DEFAULT_THEME, "light": {**DEFAULT_THEME["light"], "ink": "#10253A"}}
    assert admin.post(A + "desk/look/", {"theme": good}, format="json").status_code == 200
    assert api.get(A + "site/").data["theme"]["light"]["ink"] == "#10253A"
    for junk in ("x", {"light": "x"}, {"neon": {}}, {"light": {"ink": "red;}"}}):
        assert admin.post(A + "desk/look/", {"theme": junk}, format="json").status_code == 400


def test_homepage_words(api, seeded, staff):
    editor = staff("editor")
    assert editor.patch(A + "desk/homepage/", {"notice": "We are closed on Friday."}, format="json").status_code == 200
    assert api.get(A + "site/").data["notice"] == "We are closed on Friday."
    assert editor.patch(A + "desk/homepage/", {"featured_story": "nothing"}, format="json").status_code == 400
    assert SiteSetting.load().featured_story is None
