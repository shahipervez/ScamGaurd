import pytest

from core.contrast import check_theme
from core.privacy import find_personal, mask_phone, personal_kinds, redact
from core.text import extract, language_of, normalise_phone, normalise_url


@pytest.mark.parametrize("raw", [
    "01712345678", "+8801712345678", "8801712345678", "008801712345678", "০১৭১২৩৪৫৬৭৮", "+৮৮০ ১৭১২-৩৪৫৬৭৮",
    "017 1234 5678", "01712-345678", "1712345678", "০১৭১২-৩৪৫৬৭৮"])
def test_phone_forms_become_one(raw):
    assert normalise_phone(raw) == "01712345678"


@pytest.mark.parametrize("raw", ["0171234567", "01112345678", "123", "", "017123456789"])
def test_not_phones(raw):
    assert normalise_phone(raw) is None


def test_extract_points_at_the_original_words():
    msg = "আপনার বিকাশ বন্ধ। কল করুন ০১৭১২-৩৪৫৬৭৮ অথবা bit.ly/abc123, ধন্যবাদ"
    found = extract(msg)
    assert [(k, v) for k, v, *_ in found] == [("phone", "01712345678"), ("link", "http://bit.ly/abc123")]
    assert [msg[a:b] for *_, a, b in found] == ["০১৭১২-৩৪৫৬৭৮", "bit.ly/abc123"]


def test_extract_many_and_facebook():
    msg = "Page https://www.facebook.com/Best.Shop.BD?ref=share call +8801812345678 or 01912345678. mail a@b.com"
    assert [(k, v) for k, v, *_ in extract(msg)] == [
        ("facebook", "facebook.com/best.shop.bd"), ("phone", "01812345678"), ("phone", "01912345678")]


def test_url_normalising():
    assert normalise_url("HTTPS://WWW.Example.com/a/?utm_source=x&fbclid=1&id=2") == "https://www.example.com/a?id=2"
    assert normalise_url("javascript:alert(1)") is None
    assert normalise_url("http://[::1") is None


@pytest.mark.parametrize("text,lang", [("আপনার অ্যাকাউন্ট বন্ধ", "bn"), ("apnar account bondho hoye jabe", "banglish"),
                                       ("your account will be closed", "en")])
def test_language(text, lang):
    assert language_of(text) == lang


@pytest.mark.parametrize("text,secret", [
    ("Call me at 01712345678 now", "01712345678"),
    ("নম্বর ০১৭১২৩৪৫৬৭৮ এ কল", "০১৭১২৩৪৫৬৭৮"),
    ("spaced 0 1 7 1 2 3 4 5 6 7 8 ok", "3 4 5 6 7 8"),
    ("NID 1990 1234 5678 90123", "5678"),
    ("account 1234-5678-9012", "9012"),
    ("TrxID 8N7A6 and id 4567891", "4567891"),
    ("mail karim.ahmed@example.com", "karim.ahmed"),
    ("Md. Karim Hossain took it", "Karim"),
    ("he is Rafiqul Islam from Dhaka", "Rafiqul"),
    ("In Rafiq Rahman's shop", "Rafiq"),
    ("Then MD KARIM HOSSAIN called", "KARIM"),
    ("মোঃ করিম হোসেন টাকা নিয়েছে", "করিম"),
    ("তার নাম: সালমা খাতুন", "সালমা"),
    ("প্রতারক রফিকুল ইসলাম পালিয়েছে", "রফিকুল"),
    ("House 12, Road 5, Banani", "House 12"),
    ("see http://evil.example/user?x=1", "evil.example"),
])
def test_redaction_removes_personal_details(text, secret):
    assert secret not in redact(text)


@pytest.mark.parametrize("text", ["I lost 5000 taka on 25-12-2026", "They asked for 20,000 taka twice", "Islami Bank called me",
                                  "আমি ১৫০০০ টাকা হারিয়েছি", "Bangladesh Police and the bank"])
def test_ordinary_text_is_left_alone(text):
    assert redact(text) == text


def test_masking_and_overlap():
    assert mask_phone("+8801712345678") == "017*****678"
    spans = find_personal("Md. Karim 01712345678 a@b.com 01712345678")
    assert all(a[2] <= b[1] for a, b in zip(spans, spans[1:], strict=False))
    assert personal_kinds("nothing here") == []


def test_theme_contrast():
    errors, pairs = check_theme({})
    assert errors == [] and len(pairs) == 24
    errors, _ = check_theme({"light": {"ink": "#9AA5AD"}})
    assert any("ink on paper" in e for e in errors)
    assert check_theme({"light": {"ink": "red"}})[0]
