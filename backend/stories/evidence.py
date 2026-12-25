"""Evidence pictures: strip hidden data, find what must not be shown, and paint it over.

Finding is automatic but never trusted alone. A public copy only exists after a moderator approved the boxes.
"""
import hashlib
import io
import secrets
import socket
import struct
from functools import lru_cache

import cv2
import numpy as np
from django.conf import settings
from django.core import signing
from django.core.files.base import ContentFile
from django.utils import timezone
from PIL import Image, ImageDraw

from checker import ocr
from core.crypto import decrypt_bytes, encrypt_bytes
from core.privacy import find_personal

LINK_SECONDS = 300


# --- malware hook ---

def scan(data: bytes) -> str:
    """clean, infected, or skipped when no scanner is connected. Uses ClamAV's INSTREAM command."""
    if not settings.CLAMAV_HOST:
        return "skipped"
    try:
        with socket.create_connection((settings.CLAMAV_HOST, settings.CLAMAV_PORT), timeout=20) as s:
            s.sendall(b"zINSTREAM\0")
            for i in range(0, len(data), 65536):
                part = data[i:i + 65536]
                s.sendall(struct.pack("!L", len(part)) + part)
            s.sendall(struct.pack("!L", 0))
            answer = s.recv(4096).decode("utf-8", "replace")
    except OSError:
        return "failed"
    return "clean" if answer.rstrip("\0\n").endswith("OK") else "infected" if "FOUND" in answer else "failed"


# --- finding what to hide ---

@lru_cache
def _faces(name):
    return cv2.CascadeClassifier(cv2.data.haarcascades + name)


def find_faces(image):
    scale = min(1.0, 1400 / max(image.size))
    small = image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))))
    grey = cv2.equalizeHist(np.asarray(small.convert("L")))
    found = []
    for name in ("haarcascade_frontalface_alt2.xml", "haarcascade_frontalface_default.xml", "haarcascade_profileface.xml"):
        for turned in (False, True) if "profile" in name else (False,):
            for x, y, w, h in _faces(name).detectMultiScale(cv2.flip(grey, 1) if turned else grey, 1.1, 4, minSize=(22, 22)):
                x = small.width - x - w if turned else x
                pad = 0.25
                found.append([round((x - w * pad) / scale), round((y - h * pad) / scale), round(w * (1 + 2 * pad) / scale),
                              round(h * (1 + 2 * pad) / scale), "face"])
    return found


def find_codes(image):
    """QR codes: a payment QR is an account number in another shape."""
    try:
        ok, points = cv2.QRCodeDetector().detectMulti(np.asarray(image.convert("L")))
    except cv2.error:
        return []
    out = []
    for quad in points if ok and points is not None else []:
        x, y, w, h = cv2.boundingRect(quad.astype(np.float32))
        out.append([x - 8, y - 8, w + 16, h + 16, "code"])
    return out


def find_private_words(image):
    boxes = []
    for line in ocr.lines_of(ocr.read_words(image)):
        text, places = "", []
        for word in line:
            text += " " if text else ""
            places.append((len(text), len(text) + len(word.text), word))
            text += word.text
        for kind, a, b in find_personal(text, links=True):
            hit = [w for s, e, w in places if s < b and a < e]
            x, y = min(w.x for w in hit), min(w.y for w in hit)
            right, bottom = max(w.x + w.w for w in hit), max(w.y + w.h for w in hit)
            pad = max(4, round((bottom - y) * 0.2))
            boxes.append([x - pad, y - pad, right - x + 2 * pad, bottom - y + 2 * pad, kind])
    return boxes


def clean_boxes(boxes, width, height):
    """Keep boxes inside the picture. Also used on boxes a moderator drew."""
    out = []
    for x, y, w, h, reason in boxes:
        x, y, w, h = (int(round(float(v))) for v in (x, y, w, h))
        x2, y2 = min(width, x + w), min(height, y + h)
        x, y = max(0, x), max(0, y)
        box = [x, y, x2 - x, y2 - y, str(reason)[:12]]
        if x2 - x >= 2 and y2 - y >= 2 and not any(_inside(box, o) for o in out):
            out = [o for o in out if not _inside(o, box)] + [box]
    return out


def _inside(a, b):
    return a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3]


def find_boxes(image):
    return clean_boxes(find_faces(image) + find_codes(image) + find_private_words(image), image.width, image.height)


def paint(image, boxes):
    """Solid boxes, not blur: blurred digits can sometimes be recovered."""
    out = image.copy()
    draw = ImageDraw.Draw(out)
    for x, y, w, h, *_ in boxes:
        draw.rectangle([x, y, x + w - 1, y + h - 1], fill=(23, 50, 77))
    return out


# --- storing ---

def _bytes(image, fmt, **kw):
    buf = io.BytesIO()
    image.save(buf, fmt, **kw)
    return buf.getvalue()


def add(story, upload):
    """Store one upload, encrypted. Raises ocr.BadImage for anything that is not a normal picture."""
    from .models import Evidence
    raw = upload.read()
    result = scan(raw)
    if result == "infected":
        raise ocr.BadImage("That file did not pass our virus scan.")
    image = ocr.open_image(raw)  # rebuilt from pixels: location, camera and owner data are gone
    image.thumbnail((2400, 2400))
    data = _bytes(image, "PNG")
    row = Evidence(story=story, width=image.width, height=image.height, scan=result, sha256=hashlib.sha256(data).hexdigest())
    row.original.save(f"{secrets.token_hex(12)}.bin", ContentFile(encrypt_bytes(data)), save=False)
    row.save()
    return row


def original(row):
    with row.original.open("rb") as f:
        return Image.open(io.BytesIO(decrypt_bytes(f.read()))).convert("RGB")


def analyse(row):
    image = original(row)
    row.boxes = find_boxes(image)
    row.text_checked = ocr.status()[0] == "connected"
    row.save(update_fields=["boxes", "text_checked"])


def unpublish(row):
    if row.public_image:
        row.public_image.delete(save=False)
    row.public_image, row.approved = "", False


def approve(row):
    """Write the public copy. Only the desk calls this, after a person looked at the boxes."""
    unpublish(row)
    image = paint(original(row), row.boxes)
    image.thumbnail((1400, 1400))
    row.public_image.save(f"{secrets.token_hex(12)}.webp", ContentFile(_bytes(image, "WEBP", quality=80)), save=False)
    row.approved = True
    row.save()


# --- short-lived links for staff ---

def signed(row, view):
    return signing.dumps([row.pk, view], salt="evidence", compress=False)


def unsign(token):
    return signing.loads(token, salt="evidence", max_age=LINK_SECONDS)


def preview(row, view):
    image = original(row)
    if view == "redacted":
        image = paint(image, row.boxes)
    image.thumbnail((1400, 1400))
    return _bytes(image, "WEBP", quality=82), timezone.now()
