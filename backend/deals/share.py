"""The evidence passport: covering private details, opening, ending."""
import json
import re
from datetime import timedelta

from django.utils import timezone

from core.crypto import keyed_hash
from core.models import public_id
from core.privacy import mask_phone, redact

from .models import SharedCase

HOURS = [1, 24, 72, 168]
MOST_NOTES = 30
MOST_LOG = 40


def initials(name):
    """Rakib Hasan -> R**** H****. Enough to compare with a screen, not enough to publish."""
    return " ".join(w[0] + "*" * min(4, max(1, len(w) - 1)) for w in re.findall(r"\S+", name)[:4])


def cover_shown(field, shown, piece):
    if field == "payee":
        return mask_phone(shown)
    if field == "shop" and piece in {"payment", "qr"}:
        return initials(shown)
    return redact(shown) if field in {"shop", "link"} else shown


def cover(result, *, quotes, note="", title=""):
    """What another person may see. Whole messages are never included, only the short lines a finding points at, and only if the owner says so."""
    def row(m, field):
        return {**m, "shown": cover_shown(field, m["shown"], m["piece"]), "quote": redact(m["quote"]) if quotes else ""}
    names = [m["shown"] for f in result["findings"] for m in f["seen"] if f["field"] == "shop" and m["piece"] in {"payment", "qr"}]
    out = {
        "title": redact(title)[:120], "note": redact(note)[:600],
        "findings": [{**f, "seen": [row(m, f["field"]) for m in f["seen"]]} for f in result["findings"]],
        "ledger": [{**x, "moments": [{**row(m, x["field"]), "speaker": ""} for m in x["moments"]]} for x in result["ledger"]],
        "tricks": [{**t, "quote": redact(t["quote"]) if quotes else ""} for t in result["tricks"]],
        "pieces": result["pieces"],
    }
    text = json.dumps(out, ensure_ascii=False)
    for name in names:  # the account holder's name may also stand inside a quoted line
        if len(name.strip()) >= 3:
            text = re.sub(re.escape(json.dumps(name.strip(), ensure_ascii=False)[1:-1]), initials(name).replace("\\", ""), text, flags=re.I)
    return json.loads(text)


def create(data, hours):
    code, owner = (public_id() + public_id() for _ in range(2))
    row = SharedCase.objects.create(view_hash=keyed_hash("case", code), owner_hash=keyed_hash("case-owner", owner), data=json.dumps(data, ensure_ascii=False),
                                    expires_at=timezone.now() + timedelta(hours=hours), log=[[timezone.now().isoformat(), "made"]])
    return row, code, owner


def find(code="", owner=""):
    live = SharedCase.objects.filter(expires_at__gt=timezone.now()).prefetch_related("notes")
    return live.filter(owner_hash=keyed_hash("case-owner", owner)).first() if owner else live.filter(view_hash=keyed_hash("case", code)).first()


def write(row, what):
    row.log = [*row.log, [timezone.now().isoformat(), what]][-MOST_LOG:]
    row.save(update_fields=["log"])
