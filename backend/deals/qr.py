"""Shows what a QR code holds. It never opens a link and never starts a payment. Same reading rules as mobile/src/lib/qr.ts."""
from decimal import Decimal, InvalidOperation

import cv2
import numpy as np

from checker import links
from core.text import extract, normalise_url, registrable_domain


def crc16(text):
    crc = 0xFFFF
    for byte in text.encode():
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return f"{crc:04X}"


def tags(text):
    """A payment code (EMV, as Bangla QR uses) is a list of tag, length, value. None when it is something else."""
    out, i = {}, 0
    while i < len(text):
        head = text[i:i + 4]
        if len(head) != 4 or not (head.isascii() and head.isdigit()):
            return None
        value = text[i + 4:i + 4 + int(head[2:])]
        if len(value) != int(head[2:]):
            return None
        out[head[:2]] = value
        i += 4 + len(value)
    return out


def decode(image):
    """The text inside the first QR code in a picture, or an empty string."""
    page = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2GRAY)
    reader = cv2.QRCodeDetector()
    longest = max(page.shape)
    for size in (longest, 900, 1500, 600):
        scale = min(size, 2400) / longest
        view = page if abs(scale - 1) < 0.01 else cv2.resize(page, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
        for v in (view, cv2.copyMakeBorder(view, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=255)):
            try:
                text, *_ = reader.detectAndDecode(v)
            except cv2.error:
                text = ""
            if text:
                return text
    return ""


def read(raw):
    raw = raw.strip()[:4000]
    out = {"kind": "text", "text": raw, "name": "", "city": "", "amount": None, "payee": "", "checksum": None, "warnings": []}
    fields = tags(raw) if raw.startswith("0002") else None
    if fields and ("59" in fields or "63" in fields):
        out.update(kind="payment", name=fields.get("59", "").strip()[:60], city=fields.get("60", "").strip()[:40],
                   checksum="63" in fields and crc16(raw[:-4]) == fields["63"].upper())
        try:
            amount = Decimal(fields["54"])
            out["amount"] = int(amount) if amount == int(amount) else float(amount)
        except (KeyError, InvalidOperation, OverflowError, ValueError):
            pass
        inside = " ".join(v for k, v in fields.items() if "26" <= k <= "51" or k == "62")
        for value in [inside, *(tags(fields[k]) or {} for k in fields if "26" <= k <= "51")]:
            for part in value.values() if isinstance(value, dict) else [value]:
                phone = next((v for k, v, _, _ in extract(part) if k == "phone"), "")
                out["payee"] = out["payee"] or phone
        if not out["checksum"]:
            out["warnings"].append({"title": "The code's own check does not add up", "why": "It may be damaged or changed. Do not pay with it. Ask the shop for a new one."})
        return out
    phone = next((v for k, v, _, _ in extract(raw) if k == "phone"), "")
    out["payee"] = phone
    url = normalise_url(raw) if " " not in raw and "." in raw else None
    if url:
        host = url.split("/")[2]
        out.update(kind="link", text=url[:600], name=registrable_domain(host))
        out["warnings"] = [{"title": s.title, "why": s.why} for s in links.offline(url, raw)]
    return out
