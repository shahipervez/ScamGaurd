"""Words and layout for the GD draft and the evidence pack.

The parts follow the Dhaka Metropolitan Police GD form (docs/SOURCES.md). The NID line is always left empty: we never ask for it.
"""
import hashlib
import io
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from xml.sax.saxutils import escape

from django.utils import timezone
from PIL import Image as Pixels
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, Frame, Image, KeepTogether, PageBreak, PageTemplate, Paragraph, Spacer, Table, TableStyle

from checker import ocr

BLANK = "." * 44
MONTHS_BN = "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর".split()
WAY = {"phone": ("by phone call", "ফোন করে"), "sms": ("by SMS", "এসএমএসের মাধ্যমে"), "facebook": ("on Facebook", "ফেসবুকে"),
       "messenger": ("on Messenger", "মেসেঞ্জারে"), "whatsapp": ("on WhatsApp", "হোয়াটসঅ্যাপে"), "telegram": ("on Telegram", "টেলিগ্রামে"),
       "website": ("through a website", "ওয়েবসাইটের মাধ্যমে"), "in_person": ("in person", "সরাসরি"), "other": ("", "")}
PAID = {"bkash": ("bKash", "বিকাশের"), "nagad": ("Nagad", "নগদের"), "rocket": ("Rocket", "রকেটের"), "bank": ("bank transfer", "ব্যাংক ট্রান্সফারের"),
        "card": ("card", "কার্ডের"), "cash": ("cash", ""), "crypto": ("crypto", "ক্রিপ্টোর"), "other": ("", ""), "none": ("", "")}


def bn_digits(text):
    return str(text).translate(str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯"))


def lakh(n):
    """12,34,567: the grouping people here read."""
    s = str(n)
    head, tail = s[:-3], s[-3:]
    parts = []
    while head:
        parts.insert(0, head[-2:])
        head = head[:-2]
    return ",".join([*parts, tail])


def date_en(d):
    return f"{d.day} {d:%B %Y}"


def date_bn(d):
    return bn_digits(f"{d.day} ") + MONTHS_BN[d.month - 1] + bn_digits(f" {d.year}")


def time_en(t):
    return f"{t.hour % 12 or 12}:{t:%M} {'am' if t.hour < 12 else 'pm'}"


def time_bn(t):
    part = "রাত" if not 4 <= t.hour < 20 else "ভোর" if t.hour < 6 else "সকাল" if t.hour < 12 else "দুপুর" if t.hour < 15 else "বিকাল" if t.hour < 18 else "সন্ধ্যা"
    return f"{part} " + bn_digits(f"{t.hour % 12 or 12}:{t:%M}")


def line(value):
    return " ".join(str(value).split()) if value else BLANK


def draft_en(f):
    today = date_en(timezone.localdate())
    clock = f" at about {time_en(f['time'])}" if f.get("time") else ""
    when = f"On {date_en(f['date'])}{clock}" if f.get("date") else f"On {BLANK}"
    way = WAY.get(f.get("contact_way") or "other")[0]
    out = [f"Date: {today}", "", "To", "The Officer in Charge",
           f"{line(f.get('station'))} Police Station" + (f", {f['district'].name}" if f.get("district") else ""), "",
           "Subject: Application to record a general diary (GD) about fraud", "", "Sir or Madam,", "",
           f"My name is {line(f.get('name'))}. Father: {line(f.get('father'))}. Mother: {line(f.get('mother'))}.",
           f"Address: {line(f.get('address'))}", f"Mobile: {line(f.get('phone'))}", f"NID number: {BLANK} (write this by hand)", "",
           f"{when}, a person or people I cannot identify contacted me{' ' + way if way else ''} and took money or information from me by deceiving me."]
    if f.get("used"):
        out.append(f"They used these numbers, accounts or links: {line(f['used'])}")
    if f.get("amount"):
        paid = PAID.get(f.get("payment_method") or "other")[0]
        out.append(f"I paid {lakh(f['amount'])} taka{' by ' + paid if paid else ''}."
                   + (f" Transaction ID: {line(f['transaction_ids'])}" if f.get("transaction_ids") else ""))
    out += ["", "What happened, in my own words:", (f.get("what") or "").strip() or f"{BLANK}\n{BLANK}", "",
            "I ask you to record this as a general diary and to take the legal steps you find necessary.", "",
            f"Signature: {BLANK}", f"Name: {line(f.get('name'))}", f"Mobile: {line(f.get('phone'))}"]
    return "\n".join(out)


def draft_bn(f):
    clock = f" আনুমানিক {time_bn(f['time'])} টার দিকে" if f.get("time") else ""
    when = f"{date_bn(f['date'])} তারিখ{clock}" if f.get("date") else f"{BLANK} তারিখ"
    way = WAY.get(f.get("contact_way") or "other")[1]
    out = [f"তারিখ: {date_bn(timezone.localdate())}", "", "বরাবর", "অফিসার ইনচার্জ",
           f"{line(f.get('station'))} থানা" + (f", {f['district'].name_bn}" if f.get("district") else ""), "",
           "বিষয়: প্রতারণার ঘটনায় সাধারণ ডায়েরি (জিডি) করার আবেদন", "", "জনাব,", "",
           f"আমি {line(f.get('name'))}, পিতা: {line(f.get('father'))}, মাতা: {line(f.get('mother'))}।",
           f"ঠিকানা: {line(f.get('address'))}", f"মোবাইল: {line(f.get('phone'))}", f"জাতীয় পরিচয়পত্র নম্বর: {BLANK} (হাতে লিখুন)", "",
           f"{when} অজ্ঞাতনামা এক বা একাধিক ব্যক্তি{' ' + way if way else ''} আমার সঙ্গে যোগাযোগ করে এবং প্রতারণা করে আমার টাকা বা তথ্য নিয়ে নেয়।"]
    if f.get("used"):
        out.append(f"তারা এসব নম্বর, অ্যাকাউন্ট বা লিংক ব্যবহার করেছে: {line(f['used'])}")
    if f.get("amount"):
        method = f.get("payment_method") or "other"
        how = "নগদ টাকায় " if method == "cash" else f"{PAID[method][1]} মাধ্যমে " if PAID[method][1] else ""
        out.append(f"আমি {how}{bn_digits(lakh(f['amount']))} টাকা দিয়েছি।"
                   + (f" ট্রানজেকশন আইডি: {line(f['transaction_ids'])}" if f.get("transaction_ids") else ""))
    out += ["", "ঘটনার বিবরণ, আমার নিজের ভাষায়:", (f.get("what") or "").strip() or f"{BLANK}\n{BLANK}", "",
            "অতএব, বিষয়টি সাধারণ ডায়েরি হিসেবে গ্রহণ করে প্রয়োজনীয় আইনানুগ ব্যবস্থা নেওয়ার জন্য অনুরোধ করছি।", "",
            f"স্বাক্ষর: {BLANK}", f"নাম: {line(f.get('name'))}", f"মোবাইল: {line(f.get('phone'))}"]
    return "\n".join(out)


# --- the PDF ---

@dataclass
class Picture:
    name: str
    code: str
    pixels: Pixels.Image

    @classmethod
    def of(cls, name, raw):
        """The code is taken from the file exactly as uploaded, so it can be compared with the one still on the phone."""
        image = ocr.open_image(raw)
        image.thumbnail((1500, 1500))
        return cls(name[-60:], hashlib.sha256(raw).hexdigest(), image)

    def flowable(self, width, height):
        buf = io.BytesIO()
        self.pixels.save(buf, "JPEG", quality=82)
        scale = min(width / self.pixels.width, height / self.pixels.height)
        return Image(buf, self.pixels.width * scale, self.pixels.height * scale, hAlign="LEFT")


INK, THREAD, MUTED, RULE = (HexColor(c) for c in ("#17324D", "#B0246B", "#40566C", "#B9C6C9"))
NOT_POLICE = "ScamGuard is not the police. This paper does not file a case. Take it to your police station or bank."
NOT_POLICE_BN = "স্ক্যামগার্ড পুলিশ নয়। এই কাগজে কোনো মামলা বা জিডি হয় না। এটি থানায় বা ব্যাংকে নিয়ে যান।"


@lru_cache
def fonts():
    folder = Path(__file__).parent.parent / "core" / "assets"
    for name, file in (("sg", "pdf-400.ttf"), ("sg-bold", "pdf-600.ttf")):
        pdfmetrics.registerFont(TTFont(name, str(folder / file), shapable=True))
    return True


def style(size=10.5, bold=False, colour=INK, **kw):
    fonts()
    return ParagraphStyle("s", fontName="sg-bold" if bold else "sg", fontSize=size, leading=size * 1.5, textColor=colour, shaping=1, splitLongWords=1, **kw)


def para(text, **kw):
    """Text from a person is escaped: ReportLab would otherwise read <tags> in it, including ones that fetch files."""
    return Paragraph(escape(str(text)), style(**kw))


def heading(en, bn):
    return [Spacer(1, 7 * mm), para(en, size=14, bold=True), para(bn, size=10.5, colour=MUTED, spaceAfter=2 * mm)]


def frame(canvas, doc):
    canvas.saveState()
    x, top = 12 * mm, A4[1] - 14 * mm
    canvas.setFillColor(THREAD)
    while top > 14 * mm:  # the woven thread, down the edge of every sheet
        canvas.rect(x, top - 5 * mm, 1.8 * mm, 5 * mm, stroke=0, fill=1)
        top -= 7 * mm
    foot = para(f"{NOT_POLICE} {NOT_POLICE_BN}", size=7.5, colour=MUTED)
    foot.wrapOn(canvas, 150 * mm, 20 * mm)
    foot.drawOn(canvas, 22 * mm, 9 * mm)
    canvas.setFont("sg", 8)
    canvas.setFillColor(MUTED)
    canvas.drawRightString(A4[0] - 16 * mm, 12 * mm, f"{doc.page}")
    canvas.restoreState()


def rows(pairs, widths, bold_first=True):
    t = Table([[para(a, bold=bold_first, size=9.5), b if isinstance(b, list) else para(b, size=10)] for a, b in pairs], colWidths=widths, hAlign="LEFT")
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.5, RULE), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
    return t


def letter(text):
    out = []
    for row in text.splitlines():
        out.append(para(row, size=12, spaceAfter=1.2 * mm) if row.strip() else Spacer(1, 3 * mm))
    return out


def build(f):
    width = A4[0] - 22 * mm - 16 * mm
    out = [para("Evidence pack", size=24, bold=True), para("প্রমাণপত্র", size=14, colour=MUTED, spaceAfter=3 * mm),
           para(f"Made on {date_en(timezone.localdate())} from what {f.get('name') or 'the person signing it'} wrote. Nobody has checked it.", size=10)]
    paid = PAID[f.get("payment_method") or "other"][0]
    facts = [("When / কখন", " ".join(filter(None, [f.get("date") and date_en(f["date"]), f.get("time") and time_en(f["time"])]))),
             ("Where / কোথায়", f["district"].name if f.get("district") else ""),
             ("They reached me / যোগাযোগ", WAY.get(f.get("contact_way") or "other")[0]),
             ("Money / টাকা", f"{lakh(f['amount'])} taka{' by ' + paid if paid else ''}" if f.get("amount") else ""),
             ("Transaction ID / ট্রানজেকশন আইডি", f.get("transaction_ids")), ("They used / তারা ব্যবহার করেছে", f.get("used"))]
    out += [*heading("The facts", "মূল তথ্য"), rows([(a, line(b)) for a, b in facts], [52 * mm, width - 52 * mm])]
    if f.get("timeline"):
        out += [*heading("Timeline", "ঘটনার ক্রম"), rows([(m["when"] or "-", m["text"]) for m in f["timeline"]], [40 * mm, width - 40 * mm])]
    elif f.get("what"):
        out += [*heading("What happened", "যা ঘটেছে"), *letter(f["what"])]
    todo = [("Your NID or another ID", "জাতীয় পরিচয়পত্র বা অন্য পরিচয়পত্র"), ("Your phone, with the chat not deleted", "ফোন, চ্যাট না মুছে"),
            ("Your bank or wallet statement", "ব্যাংক বা ওয়ালেটের স্টেটমেন্ট"),
            ("The complaint number from your bank or wallet company", "ব্যাংক বা ওয়ালেট কোম্পানির অভিযোগ নম্বর"),
            ("Two printed copies of this pack. Ask for the GD number on yours.", "এই কাগজের দুই কপি। নিজের কপিতে জিডি নম্বর লিখিয়ে নিন।")]
    box = Table([[""]], colWidths=[4 * mm], rowHeights=[4 * mm], style=[("BOX", (0, 0), (-1, -1), 0.9, INK)])
    check = Table([[box, [para(a, size=10), para(b, size=9, colour=MUTED)]] for a, b in todo], colWidths=[9 * mm, width - 9 * mm], hAlign="LEFT",
                  style=[("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)])
    out.append(KeepTogether([*heading("Take with you", "সঙ্গে নিন"), check]))
    for text in (f.get("draft_bn"), f.get("draft_en")):
        if text and text.strip():
            out += [PageBreak(), *letter(text)]
    pictures = f.get("images") or []
    if pictures:
        out += [PageBreak(), para("Pictures", size=14, bold=True), para("ছবি", size=10.5, colour=MUTED),
                para("Keep the original files on your phone. The code under each picture shows whether a file "
                     "has been changed since this pack was made.", size=9.5, spaceAfter=4 * mm)]
        for i, p in enumerate(pictures, 1):
            out.append(KeepTogether([p.flowable(width, 90 * mm), Spacer(1, 2 * mm), para(f"{i}. {p.name}", bold=True, size=9.5),
                                     para(f"SHA-256: {p.code}", size=7.5, colour=MUTED), Spacer(1, 6 * mm)]))
    buf = io.BytesIO()
    doc = BaseDocTemplate(buf, pagesize=A4, title="Evidence pack", author="", creator="ScamGuard", leftMargin=22 * mm, rightMargin=16 * mm,
                          topMargin=16 * mm, bottomMargin=24 * mm)
    doc.addPageTemplates(PageTemplate("sheet", [Frame(22 * mm, 24 * mm, width, A4[1] - 40 * mm, 0, 0, 0, 0)], onPage=frame))
    doc.build(out)
    return buf.getvalue()
