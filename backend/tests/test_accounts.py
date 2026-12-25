import pytest

from accounts.models import User
from core.crypto import EncryptedTextField, keyed_hash
from core.models import audit

pytestmark = pytest.mark.django_db
PW = "a-long-password-1"


def test_register_sign_in_and_out(api):
    r = api.post("/api/v1/auth/register/", {"username": "rima", "password": PW})
    assert r.status_code == 201 and r.data["user"]["role"] == "member" and r.data["user"]["abilities"] == []
    assert "password" not in str(r.data)
    assert api.post("/api/v1/auth/logout/").data["user"] is None
    assert api.post("/api/v1/auth/login/", {"username": "rima", "password": "nope"}).status_code == 400
    assert api.post("/api/v1/auth/login/", {"username": "rima", "password": PW}).data["user"]["username"] == "rima"


def test_nobody_can_choose_their_own_role(api):
    api.post("/api/v1/auth/register/", {"username": "x1", "password": PW, "role": "admin", "is_superuser": True})
    u = User.objects.get(username="x1")
    assert u.role == "member" and not u.is_staff and not u.is_superuser


def test_weak_password_refused(api):
    assert api.post("/api/v1/auth/register/", {"username": "x2", "password": "password"}).status_code == 400


def test_guessing_passwords_is_slowed_on_every_door(client, api, make_user):
    make_user("boss", "admin")
    for _ in range(15):
        client.post("/control/login/", {"username": "boss", "password": "wrong"})
    # Even the right password is refused now, at the staff door and at the API.
    client.post("/control/login/", {"username": "boss", "password": "a-long-password-1"})
    assert "_auth_user_id" not in client.session
    r = api.post("/api/v1/auth/token/", {"username": "boss", "password": "a-long-password-1"}, format="json")
    assert r.status_code == 429 and "15 minutes" in str(r.data)
    # Somebody at another address still gets in: a stranger cannot lock the desk out.
    ok = api.post("/api/v1/auth/token/", {"username": "boss", "password": "a-long-password-1"}, format="json", HTTP_X_FORWARDED_FOR="203.0.113.9")
    assert ok.status_code == 200


def test_token_for_the_phone_app(api, make_user):
    make_user("app")
    token = api.post("/api/v1/auth/token/", {"username": "app", "password": PW}).data["token"]
    api.credentials(HTTP_AUTHORIZATION=f"Token {token}")
    assert api.get("/api/v1/auth/session/").data["user"]["username"] == "app"


def test_export_and_delete(api, make_user):
    make_user("gone")
    assert api.get("/api/v1/auth/account/").status_code in (401, 403)
    api.post("/api/v1/auth/login/", {"username": "gone", "password": PW})
    assert api.get("/api/v1/auth/account/").data["username"] == "gone"
    assert api.delete("/api/v1/auth/account/", {"password": "wrong"}).status_code == 400
    assert api.delete("/api/v1/auth/account/", {"password": PW}).status_code == 204
    assert not User.objects.filter(username="gone").exists()


def test_session_writes_need_csrf(make_user):
    from rest_framework.test import APIClient
    make_user("c")
    c = APIClient(enforce_csrf_checks=True)
    c.login(username="c", password=PW)
    assert c.post("/api/v1/auth/logout/").status_code == 403


@pytest.mark.parametrize("role,staff", [("member", False), ("moderator", False), ("analyst", False), ("editor", True), ("admin", True)])
def test_content_admin_access(client, make_user, role, staff):
    make_user("u", role)
    client.login(username="u", password=PW)
    assert (client.get("/control/scams/scamtype/").status_code == 200) is staff
    # Only admins manage people, and an editor cannot promote anyone.
    assert (client.get("/control/accounts/user/").status_code == 200) is (role == "admin")


def test_audit_log_is_append_only(make_user):
    u = make_user()
    row = audit(u, "tested", u)
    with pytest.raises(ValueError):
        row.save()
    with pytest.raises(ValueError):
        row.delete()


def test_encryption_round_trip():
    f = EncryptedTextField()
    stored = f.get_prep_value("গোপন 01712345678")
    assert "017" not in stored and f.from_db_value(stored, None, None) == "গোপন 01712345678"
    assert keyed_hash("a", "1") != keyed_hash("b", "1")


def test_seed_twice_changes_nothing(seeded):
    from django.core.management import call_command

    from core.models import District
    from scams.models import EmergencyContact, ScamType
    ScamType.objects.filter(slug="street").update(name="Edited by an editor")
    before = [m.objects.count() for m in (District, ScamType, EmergencyContact)]
    call_command("seed", verbosity=0)
    assert before == [m.objects.count() for m in (District, ScamType, EmergencyContact)] == [64, 19, 9]
    assert ScamType.objects.get(slug="street").name == "Edited by an editor"


def test_theme_and_districts(api, seeded):
    assert api.get("/api/v1/site/").data["theme"]["light"]["paper"] == "#E6EFEA"
    assert len(api.get("/api/v1/districts/").data) == 64
