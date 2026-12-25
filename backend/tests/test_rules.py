import pytest

from checker.rules import analyse

HIGH = [
    # Bangla
    "আপনার বিকাশ অ্যাকাউন্ট বন্ধ হয়ে যাবে। এখনই ওটিপি কোডটি বলুন।",
    "প্রিয় গ্রাহক, আপনার নগদ একাউন্ট সাময়িক বন্ধ। চালু করতে আপনার পিন নম্বর দিন ০১৭১২৩৪৫৬৭৮",
    "অভিনন্দন! আপনি ২৫ লক্ষ টাকার লটারি জিতেছেন। রেজিস্ট্রেশন ফি ৫০০০ টাকা বিকাশ করুন",
    "টাকা না দিলে তোমার ভিডিও ভাইরাল করে দেব, কাউকে বলবি না",
    # Banglish
    "Apnar bkash account bondho hoye jabe, otp ta bolen ekhoni",
    "ghore bose protidin 2000 taka income korun, telegram e join korun, age 500 taka deposit korte hobe",
    "Vai vul kore apnar number e 5000 taka chole geche, taratari ferot den",
    # English
    "Your bKash account will be blocked today. Send your PIN and OTP to this number immediately",
    "Congratulations! You won 10 lakh taka. Pay the processing fee to claim your prize",
    "Earn 3000 per day, like YouTube videos. Join our Telegram group. Deposit 1000 to unlock tasks",
]
CAREFUL = [
    "আজকের অফার! অর্ডার কনফার্ম করতে অগ্রিম ৫০০ টাকা পাঠান",
    "Dost khub joruri 5000 taka lagbe, rate diye dibo",
    "Your parcel is on hold. Update your address here",
    "Install AnyDesk so our support officer can fix your account",
]
NONE = [
    # Genuine messages people really receive
    "Your bKash verification code is 482913. Do not share your PIN or OTP with anyone. bKash never asks for them.",
    "আপনার ওটিপি ৪৮২৯১৩। এই কোড কাউকে দেবেন না। বিকাশ কখনো পিন বা ওটিপি চায় না।",
    "Apnar OTP kauke diben na",
    "আজ বিকেলে মাঠে আসবি? বল নিয়ে আসিস",
    "Meeting moved to 4pm, see you at the office",
    "Tk 500.00 received from 01712345678. Balance Tk 1,240.50",
    "Ammu, ami basay pouche gechi",
    "",
]


@pytest.mark.parametrize("text", HIGH)
def test_high_risk(text):
    r = analyse(text)
    assert r.level == "high", (r.score, [s.code for s in r.signals])


@pytest.mark.parametrize("text", CAREFUL)
def test_careful(text):
    r = analyse(text)
    assert r.level == "careful", (r.score, [s.code for s in r.signals])


@pytest.mark.parametrize("text", NONE)
def test_no_warning(text):
    r = analyse(text)
    assert r.level == "none", (r.score, [s.code for s in r.signals])


def test_marks_cover_the_exact_suspicious_words():
    text = "প্রিয় গ্রাহক, এখনই ওটিপি কোডটি বলুন।"
    marks = [text[a:b] for s in analyse(text).signals for a, b in s.spans]
    assert any("ওটিপি" in m and "বলুন" in m for m in marks) and "এখনই" in marks


def test_every_signal_explains_itself():
    for text in HIGH + CAREFUL:
        for s in analyse(text).signals:
            assert s.title and s.why and "safe" not in (s.title + s.why).lower()


@pytest.mark.parametrize("text,slug", [
    (HIGH[0], "otp-pin-theft"), (HIGH[2], "lottery-prize"), (HIGH[3], "romance-blackmail"), (HIGH[5], "fake-job-task"),
    (HIGH[6], "wrong-transfer"), (CAREFUL[2], "courier-customs"), (CAREFUL[3], "fake-customer-care")])
def test_scam_type_guess(text, slug):
    assert analyse(text).scam_types[0] == slug


def test_one_word_alone_is_never_high():
    for text in ("OTP", "urgent", "bkash", "telegram", "লটারি", "advance", "video call"):
        assert analyse(text).level != "high"


def test_long_hostile_text_is_quick():
    import time
    start = time.perf_counter()
    analyse("aaaa 0171 " * 900 + "ওটিপি " * 500)
    assert time.perf_counter() - start < 1.5


def test_held_out_messages():
    """Messages the first version got wrong."""
    assert analyse("Eid er train ticket ache 4 ta, age bkash koren tarpor pdf dibo").level == "careful"
    assert analyse("Eid er train ticket ache 4 ta, age bkash koren tarpor pdf dibo").scam_types[0] in {"fake-tickets", "advance-payment"}
    assert analyse("ভাই, টাকা ফেরত দিন, দুই মাস হয়ে গেল").level == "none"
