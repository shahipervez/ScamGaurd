"""One A4 sheet for a shop, school or mosque, in Bangla or English. A PDF to print, and a picture of it to look at first."""
import io
from functools import lru_cache
from pathlib import Path
from xml.sax.saxutils import escape

import pypdfium2
from django.conf import settings
from django.http import Http404, HttpResponse
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph

from core.contrast import DEFAULT_THEME
from core.drawing import rosette
from core.seed.learning import POSTERS
from scams.models import EmergencyContact
from scams.papers import fonts

C = {k: HexColor(v) for k, v in DEFAULT_THEME["light"].items()}


@lru_cache
def display_font():
    fonts()
    pdfmetrics.registerFont(TTFont("sg-display", str(Path(settings.BASE_DIR) / "core" / "assets" / "pdf-700.ttf"), shapable=True))
    return True


def block(canvas, text, x, top, width, size, font="sg-bold", colour="ink", leading=1.32):
    """Draw wrapped text down from `top`. Returns where it ended."""
    p = Paragraph(escape(text), ParagraphStyle("p", fontName=font, fontSize=size, leading=size * leading, textColor=C[colour], shaping=1))
    _, h = p.wrap(width, 400 * mm)
    p.drawOn(canvas, x, top - h)
    return top - h


def qr(canvas, value, x, y, size):
    code = QrCodeWidget(value, barLevel="M", barFillColor=C["ink"])
    x0, y0, x1, y1 = code.getBounds()
    d = Drawing(size, size, transform=[size / (x1 - x0), 0, 0, size / (y1 - y0), 0, 0])
    d.add(code)
    renderPDF.draw(d, canvas, x, y)


def draw(place, lang):
    display_font()
    bn = lang == "bn"
    en_title, bn_title, rules = POSTERS[place]
    w, h = A4
    buf = io.BytesIO()
    c = Canvas(buf, pagesize=A4)
    c.setTitle(en_title)
    c.setStrokeColor(C["violet"])  # line-work in the corner, like a banknote
    c.setLineWidth(0.35)
    c.setStrokeAlpha(0.55)
    for curve in rosette(f"poster-{place}", 16):
        path = c.beginPath()
        for i, (px, py) in enumerate(curve):
            (path.lineTo if i else path.moveTo)(w - 14 * mm + px * 46 * mm, h - 12 * mm + py * 46 * mm)
        c.drawPath(path)
    c.setStrokeAlpha(1)
    c.setFillColor(C["thread"])
    y = h
    while y > 0:
        c.rect(14 * mm, y - 9 * mm, 4 * mm, 9 * mm, stroke=0, fill=1)
        y -= 13 * mm
    x, width = 30 * mm, w - 30 * mm - 16 * mm
    y = block(c, bn_title if bn else en_title, x, h - 26 * mm, 128 * mm, 50 if bn else 47, "sg-display", leading=1.24 if bn else 1.08)
    y -= 15 * mm
    for i, (en, bangla) in enumerate(rules, 1):
        n = "১২৩"[i - 1] if bn else str(i)
        end = block(c, bangla if bn else en, x + 19 * mm, y, width - 19 * mm, 28, "sg-bold", leading=1.4)
        block(c, n, x, y + 2.5 * mm, 17 * mm, 42, "sg-display", "thread", 1.2)
        y = end - 11 * mm
    c.setFillColor(C["ink"])
    c.rect(x, 24 * mm, width, 54 * mm, stroke=0, fill=1)
    c.setFillColor(C["sheet"])
    c.rect(x + 6 * mm, 30 * mm, 42 * mm, 42 * mm, stroke=0, fill=1)
    qr(c, f"{settings.PUBLIC_URL}/check", x + 7 * mm, 31 * mm, 40 * mm)
    tx, tw = x + 55 * mm, width - 61 * mm
    end = block(c, "সন্দেহ হলে আগে যাচাই করুন" if bn else "Not sure? Check it first.", tx, 73 * mm, tw, 21, "sg-display", "sheet", 1.25)
    contacts = list(EmergencyContact.objects.exclude(checked_at=None).filter(group="provider"))
    numbers = "   ".join(f"{(x_.name_bn or x_.name) if bn else x_.name} {x_.number}" for x_ in contacts)
    end = block(c, "ক্যামেরা দিয়ে কোডটি স্ক্যান করুন।" if bn else "Point your phone camera at the code.", tx, end - 1 * mm, tw, 13, "sg", "sheet", 1.4)
    if numbers:
        block(c, ("টাকা চলে গেলে এখনই ফোন করুন: " if bn else "Already paid? Call now: ") + numbers, tx, end - 2 * mm, tw, 12.5, "sg-bold", "sheet", 1.45)
    block(c, "স্ক্যামগার্ড পুলিশ বা ব্যাংক নয়।" if bn else "ScamGuard is not the police or a bank.", x, 19 * mm, width, 9.5, "sg")
    c.save()
    return buf.getvalue()


def poster(request, place, lang, kind):
    if place not in POSTERS or lang not in ("bn", "en") or kind not in ("pdf", "png"):
        raise Http404
    data = draw(place, lang)
    if kind == "png":
        page = pypdfium2.PdfDocument(data)[0].render(scale=1.1).to_pil()
        buf = io.BytesIO()
        page.convert("P", palette=1, colors=64).save(buf, "PNG", optimize=True)
        data = buf.getvalue()
    return HttpResponse(data, content_type="application/pdf" if kind == "pdf" else "image/png", headers={"Cache-Control": "public, max-age=86400"})
