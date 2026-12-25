"""Safety rules 4 and 6: masking, two independent reports, expiry, disputes."""
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from scams.models import Dispute, Identifier, IdentifierReport
from stories import service
from stories.models import Story

NUMBER = "01700000001"
BODY = "They called me and asked for money for a job. I sent it to their wallet and they blocked me afterwards."


@pytest.fixture
def people(make_user):
    def make(n):
        out = []
        for i in range(n):
            c = APIClient()
            c.force_authenticate(make_user(f"person{i}"))
            out.append(c)
        return out
    return make


def tell(client, i=0):
    r = client.post("/api/v1/stories/", {"title": f"Job scam number {i}", "body": f"{BODY} Story {i}.", "identifiers": "+৮৮০ ১৭০০-০০০০০১", "agree": True}, format="json")
    assert r.status_code == 201, r.data


def reports(client):
    return client.post("/api/v1/check/", {"text": NUMBER}, format="json").data["found"][0]["reports"]


def test_a_number_needs_approval_and_two_people(api, seeded, people, staff):
    a, b = people(2)
    tell(a, 1)
    tell(a, 2)  # the same person again
    assert IdentifierReport.objects.count() == 1
    tell(b, 3)
    assert reports(api) == 0, "nothing shows before moderation"
    mod = staff()
    first, second = IdentifierReport.objects.order_by("pk")
    assert mod.post(f"/api/v1/desk/reports/{first.pk}/", {"approve": True}, format="json").status_code == 200
    assert reports(api) == 0, "one person is not enough"
    assert mod.post(f"/api/v1/desk/reports/{second.pk}/", {"approve": True}, format="json").status_code == 200
    assert reports(api) == 2
    IdentifierReport.objects.filter(pk=first.pk).update(expires_at=timezone.now() - timedelta(minutes=1))
    assert reports(api) == 0, "reports expire after 12 months"
    tell(a, 4)  # the same person renews it, and it is reviewed again
    assert reports(api) == 0
    mod.post(f"/api/v1/desk/reports/{first.pk}/", {"approve": True}, format="json")
    assert reports(api) == 2


def approved(n):
    row = Identifier.for_value("phone", NUMBER)
    for i in range(n):
        row.reports.create(reporter_key=f"k{i}", status="approved")
    return row


def dispute(client, status=202, **kw):
    r = client.post("/api/v1/disputes/", {"target_type": "identifier", "target_id": NUMBER, "kind": "owner", "message": "This is my number since May.", **kw}, format="json")
    assert r.status_code == status, r.data
    return r.data


def test_a_credible_dispute_hides_and_a_rejected_one_shows_again(api, seeded, staff):
    approved(3)
    dispute(api, reply="I bought this SIM in May. Call me on 01711111111")
    assert reports(api) == 3
    mod, d = staff(), Dispute.objects.get()
    url = f"/api/v1/desk/disputes/{d.pk}/"
    assert mod.post(url, {"action": "credible"}, format="json").status_code == 200
    assert reports(api) == 0
    mod.post(url, {"action": "reject", "publish_reply": True}, format="json")
    found = api.post("/api/v1/check/", {"text": NUMBER}, format="json").data["found"][0]
    assert found["reports"] == 3 and "I bought this SIM" in found["owner_reply"] and "01711111111" not in found["owner_reply"]


def test_three_different_people_hide_a_record_at_once(api, seeded, people):
    approved(3)
    dispute(api)
    dispute(api)
    assert Dispute.objects.count() == 1, "one person counts once"
    a, b = people(2)
    dispute(a)
    assert reports(api) == 3
    dispute(b)
    assert reports(api) == 0


def test_upheld_dispute_stays_hidden(api, seeded, staff):
    approved(2)
    dispute(api)
    staff().post(f"/api/v1/desk/disputes/{Dispute.objects.get().pk}/", {"action": "uphold", "note": "Bill checked"}, format="json")
    assert reports(api) == 0


def test_the_form_never_reveals_whether_a_number_is_on_record(api, seeded):
    unknown = dispute(api)
    approved(2)
    assert dispute(api) == unknown
    assert dispute(api, target_id="not a number") == unknown


def test_a_disputed_story_disappears(api, seeded, staff):
    from django.core.management import call_command
    call_command("seed", samples=True, verbosity=0)
    s = Story.objects.first()
    dispute(api, target_type="story", target_id=s.public_id, kind="wrong")
    staff().post(f"/api/v1/desk/disputes/{Dispute.objects.get().pk}/", {"action": "credible"}, format="json")
    assert api.get(f"/api/v1/stories/{s.public_id}/").status_code == 404
    assert api.get(f"/share/story/{s.public_id}.png").status_code == 404


def test_numbers_are_encrypted_and_cannot_be_listed(api, seeded):
    from django.db import connection
    approved(3)
    with connection.cursor() as c:
        c.execute("select value, lookup from scams_identifier")
        assert NUMBER not in str(c.fetchall())
    for part in ("0170000000", "01700000002", "1700000"):
        found = api.post("/api/v1/check/", {"text": part}, format="json").data["found"]
        assert not any(f["reports"] for f in found)


@pytest.mark.parametrize("role,code", [("member", 403), ("analyst", 403), ("editor", 403), ("moderator", 200), ("admin", 200)])
def test_who_may_open_the_queue(seeded, staff, role, code):
    assert staff(role).get("/api/v1/desk/queue/").status_code == code


def test_every_staff_address_refuses_visitors(api, seeded):
    from config.api_urls import urlpatterns
    desk = [str(p.pattern) for p in urlpatterns if str(p.pattern).startswith("desk/")]
    assert len(desk) >= 9
    for d in desk:
        url = "/api/v1/" + d.replace("<str:public_id>", "x").replace("<int:pk>", "1").replace("<str:token>", "x").replace("<slug:slug>", "x")
        for verb in ("get", "post", "patch", "delete", "put"):
            assert getattr(api, verb)(url).status_code in (401, 403, 405), url


def test_only_admins_read_the_audit_log(seeded, staff):
    assert staff("moderator").get("/api/v1/desk/audit/").status_code == 403
    assert staff("admin").get("/api/v1/desk/audit/").status_code == 200


def test_publish_gate_removes_details_a_moderator_missed(api, seeded):
    from tests.test_stories import ready, send
    send(api)
    s = ready(Story.objects.get())
    s.public_body = "He is Md. Karim Uddin, call 01712345678, NID 1990123456789, house 12 road 5"
    s.save()
    service.publish(s, None)
    text = str(api.get(f"/api/v1/stories/{s.public_id}/").data)
    for secret in ("Karim", "01712345678", "1990123456789", "road 5"):
        assert secret not in text
