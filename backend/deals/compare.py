"""Puts every piece of a deal side by side and says what agrees, what does not, and what nobody has said yet.

A difference is not fraud. Nothing here calls a person or an account fraudulent, and there is no score:
each finding is "mismatched", "matched" or "unknown", with the exact words it came from and a question to ask.
English texts double as translation keys, and Bangla is sent along because the words matter most to the buyer.
"""
from difflib import SequenceMatcher

from checker.rules import analyse
from core.text import normalise

from .claims import PIECES, Claim, is_buyer, read, speakers, taka

LEDGER = ["price", "delivery_fee", "extra_fee", "advance", "pay_when", "delivery_time", "warranty", "returns", "storage", "condition", "original", "payee"]
ONE_VALUE = ["storage", "condition", "original", "model", "size"]  # what the item is
ORDER = {p: i for i, p in enumerate(PIECES)}

# code: (title, why, question for the seller, title bn, why bn, question bn)
TEXTS = {
    "price_changed": ("The price changed", "The listing or an earlier message said something else.", "The price was different before. Why has it changed?",
                      "দাম বদলে গেছে", "বিজ্ঞাপনে বা আগের মেসেজে অন্য দাম লেখা ছিল।", "আগে তো অন্য দাম ছিল। দাম বদলাল কেন?"),
    "asked_amount": ("The amount you are asked to pay does not fit the agreed price", "We added the price, fees and advance that were mentioned. None of the sums gives this amount.",
                     "How did you get this amount? Please write each part.", "যে টাকা চাওয়া হচ্ছে তা ঠিক করা দামের সঙ্গে মেলে না", "উল্লেখ করা দাম, চার্জ ও অগ্রিম যোগ করে দেখেছি। কোনো হিসাবেই এই টাকা আসে না।",
                     "এই টাকার হিসাবটা কীভাবে হলো? প্রতিটি অংশ লিখে দিন।"),
    "amount_fits": ("The amount fits the agreed price", "The sum matches what was agreed.", "", "টাকার পরিমাণ ঠিক করা দামের সঙ্গে মেলে", "হিসাব আগের কথার সঙ্গে মিলছে।", ""),
    "new_fee": ("A fee appeared that the listing did not mention", "Small extra fees after you have agreed are a common way to ask again and again.", "Is this the last charge? Please write the full total.",
                "বিজ্ঞাপনে ছিল না এমন চার্জ এসেছে", "রাজি হওয়ার পর ছোট ছোট বাড়তি চার্জ চাওয়া বারবার টাকা নেওয়ার পরিচিত উপায়।", "এটাই কি শেষ চার্জ? মোট কত টাকা লিখে দিন।"),
    "delivery_fee_changed": ("The delivery charge changed", "Different pieces give a different charge.", "Which delivery charge is right?", "ডেলিভারি চার্জ বদলে গেছে", "এক জায়গায় এক রকম চার্জ লেখা।", "কোন ডেলিভারি চার্জটা ঠিক?"),
    "pay_first": ("First pay on delivery, now pay before", "The offer let you see the item before paying. That protection is gone.", "The post says cash on delivery. Can I pay when it arrives?",
                  "আগে ছিল পণ্য পেয়ে টাকা, এখন আগেই টাকা চাইছে", "প্রথমে পণ্য দেখে টাকা দেওয়ার সুযোগ ছিল। সেই সুরক্ষা আর নেই।", "পোস্টে ক্যাশ অন ডেলিভারি লেখা। পণ্য পেয়ে টাকা দিতে পারব?"),
    "delivery_slipped": ("Delivery is now later than promised", "The first promise was shorter.", "What is the exact delivery date?", "ডেলিভারির সময় পিছিয়ে গেছে", "প্রথমে কম সময়ের কথা বলা হয়েছিল।", "ঠিক কোন তারিখে পাব?"),
    "warranty_less": ("The warranty became shorter or is gone", "Compare the two sentences before you agree.", "Which warranty will be written on the invoice?", "ওয়ারেন্টি কমে গেছে বা আর নেই", "রাজি হওয়ার আগে দুটি কথা মিলিয়ে দেখুন।", "ইনভয়েসে কোন ওয়ারেন্টি লেখা থাকবে?"),
    "returns_less": ("The return promise became weaker or is gone", "Compare the two sentences before you agree.", "Can I return it if it is not as shown?", "ফেরত দেওয়ার শর্ত কমে গেছে বা আর নেই", "রাজি হওয়ার আগে দুটি কথা মিলিয়ে দেখুন।", "ছবির মতো না হলে ফেরত দিতে পারব?"),
    "item_changed": ("This is not the same item", "The item you are offered differs from the one in the listing.", "The post shows a different item. Which one will you send?", "এটা একই পণ্য নয়", "বিজ্ঞাপনের পণ্য আর এখন যা দিতে চাইছে তা আলাদা।", "পোস্টে অন্য পণ্য। আপনি কোনটা পাঠাবেন?"),
    "payee_changed": ("The payment number is different", "You were given more than one number. A changed number is also what happens when an account is taken over.", "Which number is yours? Please confirm it from your page or by phone.",
                      "টাকা পাঠানোর নম্বর আলাদা", "একাধিক নম্বর দেওয়া হয়েছে। কারও অ্যাকাউন্ট হ্যাক হলেও নম্বর বদলে যায়।", "কোন নম্বরটা আপনার? পেজ থেকে বা ফোনে নিশ্চিত করুন।"),
    "payee_same": ("The payment number is the same everywhere", "It appears in more than one piece.", "", "সব জায়গায় একই নম্বর", "একাধিক জায়গায় একই নম্বর আছে।", ""),
    "name_differs": ("The account name is not the shop's name", "Small shops often use the owner's own account, so this alone proves nothing. Ask before you pay.", "Whose name is on this account?",
                     "অ্যাকাউন্টের নাম আর দোকানের নাম আলাদা", "ছোট দোকান অনেক সময় মালিকের নিজের অ্যাকাউন্ট ব্যবহার করে, তাই শুধু এটুকু কিছু প্রমাণ করে না। টাকা দেওয়ার আগে জিজ্ঞেস করুন।", "এই অ্যাকাউন্টটা কার নামে?"),
    "name_same": ("The names agree", "The shop and the account use the same name.", "", "নাম মিলেছে", "দোকান ও অ্যাকাউন্টের নাম একই।", ""),
    "wallet_differs": ("The wallet is different", "One piece names one wallet, another piece names another.", "Which wallet should I use, and why did it change?", "ওয়ালেট আলাদা", "এক জায়গায় এক ওয়ালেট, আরেক জায়গায় অন্যটা।", "কোন ওয়ালেটে দেব, আর বদলাল কেন?"),
    "link_differs": ("The website address is different", "Look at both addresses letter by letter.", "Which website is yours?", "ওয়েবসাইটের ঠিকানা আলাদা", "দুটি ঠিকানা অক্ষর ধরে মিলিয়ে দেখুন।", "কোন ওয়েবসাইটটা আপনার?"),
    "same": ("This stayed the same", "It is the same in every piece that mentions it.", "", "এটা একই আছে", "যেখানে যেখানে আছে, সব জায়গায় একই।", ""),
}
MISSING = {
    "price": ("Nobody has written the price yet", "What is the full price, with every charge?", "দাম এখনো কোথাও লেখা নেই", "সব চার্জসহ মোট দাম কত?"),
    "delivery_time": ("No delivery date yet", "When exactly will I get it?", "কবে পাবেন তা লেখা নেই", "ঠিক কবে পাব?"),
    "returns": ("Nothing about returns", "What if it is broken or not as shown?", "ফেরত নিয়ে কিছু লেখা নেই", "ভাঙা বা অন্য রকম হলে কী হবে?"),
    "pay_when": ("Not clear when you pay", "Can I pay when it arrives?", "টাকা কখন দেবেন তা পরিষ্কার নয়", "পণ্য পেয়ে টাকা দিতে পারব?"),
    "payee": ("No payment number to compare", "Which number, and in whose name?", "মিলিয়ে দেখার মতো কোনো নম্বর নেই", "কোন নম্বর, কার নামে?"),
    "shop": ("The account name is not known yet", "What name will I see when I pay?", "অ্যাকাউন্টের নাম এখনো জানা নেই", "টাকা দেওয়ার সময় কার নাম দেখাবে?"),
}


def finding(code, field, claims, status="mismatched"):
    title, why, ask, title_bn, why_bn, ask_bn = TEXTS[code]
    return {"code": code, "field": field, "status": status, "title": title, "why": why, "ask": ask, "title_bn": title_bn, "why_bn": why_bn, "ask_bn": ask_bn,
            "seen": [{"piece": c.piece, "shown": c.shown, "quote": c.quote, "when": c.when} for c in claims]}


def missing(field):
    title, ask, title_bn, ask_bn = MISSING[field]
    return {"code": f"missing_{field}", "field": field, "status": "unknown", "title": title, "why": "Ask before you pay.", "ask": ask, "title_bn": title_bn, "why_bn": "টাকা দেওয়ার আগে জিজ্ঞেস করুন।", "ask_bn": ask_bn, "seen": []}


def same_name(a, b):
    a, b = (" ".join(normalise(x).text.replace(".", " ").split()) for x in (a, b))
    return a in b or b in a or SequenceMatcher(None, a, b).ratio() >= 0.8


def _by_value(claims):
    """The first claim for each different value, in order."""
    out = {}
    for c in claims:
        out.setdefault(c.value, c)
    return list(out.values())


def _sums(of):
    """Every amount the agreed words could add up to, with the sum written out."""
    fees = [c for c in of("delivery_fee") if c.value]
    extra = [c for c in of("extra_fee")]
    out = {}
    for p in of("price"):
        out.setdefault(p.value, p.shown)
        for f in fees:
            out.setdefault(p.value + f.value, f"{p.shown} + {f.shown}")
        for a in of("advance"):
            if a.value < p.value:
                out.setdefault(p.value - a.value, f"{p.shown} - {a.shown}")
                for f in fees:
                    out.setdefault(p.value + f.value - a.value, f"{p.shown} + {f.shown} - {a.shown}")
        for x in extra:
            out.setdefault(p.value + x.value, f"{p.shown} + {x.shown}")
            for f in fees:
                out.setdefault(p.value + f.value + x.value, f"{p.shown} + {f.shown} + {x.shown}")
    for a in of("advance"):
        for f in fees + extra:
            out.setdefault(a.value + f.value, f"{a.shown} + {f.shown}")
    for c in of("advance") + of("delivery_fee") + of("total"):
        if c.value:
            out.setdefault(c.value, c.shown)
    return out


def findings_of(claims):
    def of(field, *pieces):
        return [c for c in claims if c.field == field and (not pieces or c.piece in pieces)]
    out = []
    prices = _by_value(of("price", "listing", "chat", "voice", "invoice"))
    if len(prices) > 1:
        out.append(finding("price_changed", "price", prices))
    elif len({c.piece for c in of("price")}) > 1:
        out.append(finding("same", "price", of("price")[:3], "matched"))

    talk = [c for c in claims if c.piece not in {"payment", "qr"}]
    sums = _sums(lambda f: [c for c in talk if c.field == f])
    asked = _by_value(of("total", "payment", "qr") + of("price", "payment", "qr"))
    if asked and sums:
        for c in asked:
            how = next((v for k, v in sums.items() if abs(k - c.value) < 1), None)
            if how:
                f = finding("amount_fits", "total", [c], "matched")
                f["seen"].append({"piece": "chat" if any(x.piece == "chat" for x in talk) else talk[0].piece, "shown": how, "quote": "", "when": ""})
            else:
                f = finding("asked_amount", "total", [*prices[-1:], *_by_value([x for x in talk if x.field == "advance"])[-1:], c])
            out.append(f)

    fees = _by_value(of("delivery_fee"))
    if len(fees) > 1:
        out.append(finding("delivery_fee_changed", "delivery_fee", fees))
    if of("extra_fee") and not of("extra_fee", "listing"):
        out.append(finding("new_fee", "extra_fee", _by_value(of("extra_fee"))))

    when = of("pay_when")
    if any(c.value == "after" for c in when) and any(c.value == "before" for c in when):
        first = next(c for c in when if c.value == "after")
        out.append(finding("pay_first", "pay_when", [first, next(c for c in when if c.value == "before")]))

    for field, code, worse in (("delivery_time", "delivery_slipped", lambda a, b: b > a), ("warranty", "warranty_less", lambda a, b: b < a), ("returns", "returns_less", lambda a, b: b < a)):
        rows = _by_value(of(field))
        number = [(0.5 if c.value == "yes" else float(c.value)) for c in rows]
        if len(rows) > 1 and any(worse(number[0], n) for n in number[1:]):
            out.append(finding(code, field, rows))
        elif rows and len({c.piece for c in of(field)}) > 1:
            out.append(finding("same", field, of(field)[:3], "matched"))

    for field in [*ONE_VALUE, "colour"]:
        first = of(field, "listing")
        later = [c for c in of(field) if c.piece != "listing"]
        other = [c for c in _by_value(later) if first and c.value not in {x.value for x in first}]
        if other:
            out.append(finding("item_changed", field, [first[0], *other]))
        elif first and later:
            out.append(finding("same", field, [first[0], later[0]], "matched"))

    payees = _by_value(of("payee"))
    paying = [c for c in payees if c.piece in {"payment", "qr"}]
    if len(payees) > 1:
        out.append(finding("payee_changed", "payee", payees))
    elif payees and len({c.piece for c in of("payee")}) > 1:
        out.append(finding("payee_same", "payee", of("payee")[:3], "matched"))
    names, account = of("shop", "listing", "chat", "invoice"), of("shop", "payment", "qr")
    if names and account:
        good = any(same_name(n.value, a.value) for n in names for a in account)
        out.append(finding("name_same" if good else "name_differs", "shop", [names[0], account[0]], "matched" if good else "mismatched"))
    wallets = _by_value(of("wallet"))
    if len(wallets) > 1:
        out.append(finding("wallet_differs", "wallet", wallets))
    sites = _by_value(of("link"))
    if len(sites) > 1:
        out.append(finding("link_differs", "link", sites))

    for field in MISSING:
        if field == "shop" and (account or not (paying or of("payee"))):
            continue
        if field == "payee" and any(c.value == "after" for c in when) and not any(c.value == "before" for c in when):
            continue
        if field == "price" and of("total"):
            continue
        if not of(field):
            out.append(missing(field))
    rank = {"mismatched": 0, "unknown": 1, "matched": 2}
    return sorted(out, key=lambda f: rank[f["status"]])


def ledger_of(claims):
    """Each promise as a line of moments. A moment says whether it changed, and whether the change is worse for the buyer."""
    worse = {"price": 1, "delivery_fee": 1, "extra_fee": 1, "advance": 1, "delivery_time": 1, "warranty": -1, "returns": -1}
    rows = []
    for field in LEDGER:
        moments, last = [], None
        for c in claims:
            if c.field != field or c.piece in {"payment", "qr"} and field not in {"payee"}:
                continue
            changed = last is not None and c.value != last.value
            if last is not None and not changed:
                continue
            bad = False
            if changed:
                if field in worse:
                    a, b = ((0.5 if x.value == "yes" else float(x.value)) for x in (last, c))
                    bad = (b - a) * worse[field] > 0
                else:
                    bad = field != "pay_when" or c.value == "before"
            moments.append({"piece": c.piece, "shown": c.shown, "quote": c.quote, "when": c.when, "speaker": c.speaker, "changed": changed, "worse": bad})
            last = c
        if moments:
            rows.append({"field": field, "moments": moments})
    return rows


def compare(pieces, me=""):
    """pieces: [{"kind", "text", "name", "amount", "payee"}]. The last three are what the person read on a screen and typed in."""
    claims, tricks, voices = [], [], []
    for p in sorted(pieces, key=lambda p: ORDER[p["kind"]]):
        kind, text = p["kind"], p.get("text", "")
        found = read(kind, text, me)
        if p.get("name"):
            found = [c for c in found if c.field != "shop"] + [Claim("shop", normalise(p["name"]).text.strip(), p["name"].strip(), kind)]
        if p.get("amount"):
            found = [c for c in found if c.field != "total"] + [Claim("total", float(p["amount"]), taka(p["amount"]), kind)]
        if p.get("payee"):
            found = [c for c in found if c.field != "payee"] + [Claim("payee", p["payee"], p["payee"], kind)]
        claims += found
        if kind in {"chat", "voice"}:
            voices += [s for s in speakers(text) if s not in voices]
        for s in analyse(text).signals:
            if s.code not in {t["code"] for t in tricks} and s.code not in {"send_money", "advance", "chat_app"}:
                a, b = s.spans[0]
                tricks.append({"code": s.code, "title": s.title, "why": s.why, "piece": kind, "quote": text[a:b]})
    return {"claims": claims, "findings": findings_of(claims), "ledger": ledger_of(claims), "tricks": tricks[:6],
            "speakers": [{"name": s, "buyer": is_buyer(s, me)} for s in voices]}
