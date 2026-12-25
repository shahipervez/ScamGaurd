"""Pictures for sharing, 1200 x 630. They hold a verdict or an approved title, never what a visitor pasted."""
import io

from django.http import HttpResponse
from PIL import Image, ImageDraw

from .contrast import DEFAULT_THEME
from .drawing import draw_block, draw_rosette, draw_text, text_width

C = DEFAULT_THEME["light"]
W, H = 1200, 630


def base(seed, colour, footer="Scam checks for Bangladesh. Hold it to the light."):
    im = Image.new("RGB", (W, H), C["paper"])
    d = ImageDraw.Draw(im)
    d.rectangle((48, 44, W - 48, H - 44), fill=C["sheet"])
    draw_rosette(im, (930, 292), 215, seed, colour)
    for y in range(44, H - 44, 26):  # the woven thread
        d.rectangle((92, y, 101, min(y + 17, H - 45)), fill=C["thread"])
    draw_text(im, (136, H - 84), "ScamGuard", "title", 34, C["ink"])
    draw_text(im, (136 + text_width("ScamGuard", "title", 34) + 20, H - 84), footer, "body", 23, C["ink"])
    return im


LEVELS = {
    "high": ("High risk", "উচ্চ ঝুঁকি", "high", "We found strong warning signs in this message. Do not pay or share a code."),
    "careful": ("Be careful", "সাবধান", "careful", "Some things here do not look right. Check before you pay."),
    "none": ("No warning found", "কোনো সতর্কতা পাওয়া যায়নি", "clear", "We found no reports. That does not prove it is genuine."),
}


def check_card(row):
    en, bn, token, line = LEVELS[row.level]
    im = base(row.public_id, C[token])
    draw_text(im, (136, 190), en, "title", 80 if len(en) < 12 else 60, C[token])
    draw_text(im, (136, 262), bn, "title", 42, C["ink"])
    y = draw_block(im, (136, 340), line, "strong", 31, C["ink"], 560)
    if row.scam_type and row.level != "none":
        draw_block(im, (136, y + 18), f"Looks like: {row.scam_type.name}", "body", 27, C["ink"], 560, max_lines=2)
    return im


def title_card(seed, title, kicker, colour="violet"):
    im = base(seed, C[colour])
    draw_text(im, (136, 132), kicker, "strong", 28, C[colour])
    size = 50 if len(title) < 60 else 40
    draw_block(im, (136, 212), title, "title", size, C["ink"], 590, leading=1.18, max_lines=5)
    return im


def pause_card():
    im = base("pause", C["thread"], footer="Paste any message, link or number to check it.")
    y = draw_block(im, (136, 190), "Check this before you pay", "title", 64, C["ink"], 560, leading=1.12)
    y = draw_text(im, (136, y + 6), "টাকা দেওয়ার আগে যাচাই করুন", "title", 38, C["thread"]) and y + 66
    draw_block(im, (136, y), "Stop for ten minutes. Call the person yourself. Never share an OTP or PIN.", "body", 27, C["ink"], 540)
    return im


def png(image, seconds=86400):
    buf = io.BytesIO()
    image.save(buf, "PNG", optimize=True)
    res = HttpResponse(buf.getvalue(), content_type="image/png")
    res["Cache-Control"] = f"public, max-age={seconds}"
    return res
