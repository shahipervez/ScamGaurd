"""Message rules for Bangla, Banglish and English. No AI, no network, no storage.

Each rule names one trick and says in plain words why it matters. The score only orders and groups them:
a message is High risk when the evidence adds up AND at least one strong sign is present.
English titles and reasons double as translation keys for the apps.
"""
import re
import unicodedata
from dataclasses import dataclass, field

from core.text import normalise

HIGH, CAREFUL = 60, 20


@dataclass
class Signal:
    code: str
    title: str
    why: str
    weight: int
    strong: bool = False
    spans: list = field(default_factory=list)
    scam_types: tuple = ()
    group: str = "message"  # message, link or reports


@dataclass
class Analysis:
    signals: list
    score: int
    level: str
    scam_types: list


def _rx(pattern):
    # The text is NFKC-normalised, so patterns must be too (য় can be one character or two).
    return re.compile(unicodedata.normalize("NFKC", pattern))


CODE = (r"(?:\bo\.?t\.?p\b|ওটিপি|\bpin\b|পিন|\bcvv\b|সিভিভি|\bpass ?word\b|পাসওয়ার্ড|verification code|\bcode ?(?:ta|ti|number)\b|"
        r"security code|কোড)")
GIVE = (r"(?:বলুন|বলেন|বলো|বলবেন(?! না)|দিন\b|দিন(?=\W|$)|দেন(?=\W|$)|দাও|পাঠান|জানান|\bbolen\b|\bbolun\b|\bbolo\b|\bden\b|\bdin\b|\bdao\b|"
        r"\bpathan\b|\bjanan\b|\bsend\b|\bshare\b|\bgive\b|\btell\b|\bprovide\b|\breply with\b|\benter your\b)")
MONEY = r"(?:৳|tk\.?|taka|টাকা|bdt|usd|\$|dollar|ডলার)"

# code, title, why, weight, strong, scam types, patterns
RULES = [
    ("ask_code", "Asks for a code, PIN or password",
     "Your wallet company and bank never need this. Whoever has it can empty your account.",
     70, True, ("otp-pin-theft", "fake-customer-care"),
     [CODE + r"[^।.!?\n]{0,30}?" + GIVE, GIVE + r"[^।.!?\n]{0,30}?" + CODE]),
    ("account_threat", "Says your account will be closed or blocked",
     "Fear stops people from checking. Open the app yourself and look.",
     30, False, ("otp-pin-theft", "fake-customer-care"),
     [r"(?:অ্যাকাউন্ট|একাউন্ট|এ্যাকাউন্ট|হিসাব|সিম|কার্ড|আইডি|বিকাশ|নগদ|রকেট)[^।!?\n]{0,30}?(?:বন্ধ|ব্লক|স্থগিত|লক|বাতিল)",
      r"\b(?:account|acc|a/c|sim|card|id|bkash|nagad|rocket)\b[^।!?\n]{0,30}?\b(?:block(?:ed)?|suspend(?:ed)?|clos(?:e|ed)|lock(?:ed)?|"
      r"disabled?|deactivat\w+|bondho|off)\b"]),
    ("sent_by_mistake", "Says money came to you by mistake",
     "The SMS is often fake. Check your real balance in the app before you do anything.",
     45, True, ("wrong-transfer",),
     [r"ভুল(?:ে| করে| বশত|বশত)[^।!?\n]{0,50}?(?:টাকা|নম্বর|নাম্বার)", r"(?:টাকা)[^।!?\n]{0,30}?ভুল(?:ে| করে)",
      r"\bv[hu]*ul(?:e| ?kore| kre)\b[^।!?\n]{0,50}?\b(?:taka|tk|number|send)\b",
      r"\b(?:by mistake|mistakenly|accidentally|wrong(?:ly)? (?:number|sent|transfer))\b"]),
    ("return_money", "Pushes you to send the money back",
     "If money really came by mistake, the wallet company can reverse it. You should not send it yourself.",
     18, False, ("wrong-transfer",),
     [r"(?:ফেরত|ফিরিয়ে|ফেরৎ)[^।!?\n]{0,15}?(?:দিন|দেন|দাও|পাঠান)", r"\b(?:ferot|ferat|return|back)\b[^।!?\n]{0,12}?\b(?:den|din|dao|pathan|koren)\b",
      r"\b(?:send|give|return)\b[^।!?\n]{0,18}?\bback\b"]),
    ("prize", "Says you won a prize or lottery",
     "You cannot win something you never entered.",
     35, False, ("lottery-prize",),
     [r"লটারি|লটারী|পুরস্কার (?:জিতে|পেয়ে)|জিতেছেন|বিজয়ী (?:হয়েছেন|নির্বাচিত)",
      r"\b(?:lottery|you(?:'ve| have)? won|jitechen|jitsen|lucky winner|claim your (?:prize|reward|gift))\b"]),
    ("fee_first", "You must pay a fee to receive something",
     "A real prize, job or loan does not cost money first. After this fee there is always another.",
     40, True, ("lottery-prize", "advance-payment"),
     [r"(?:রেজিস্ট্রেশন|প্রসেসিং|প্রসেসিং|নিবন্ধন|ট্যাক্স|কাস্টমস|মেডিকেল|ফাইল) ?(?:ফি|চার্জ|খরচ)",
      r"\b(?:registration|processing|clearance|customs?|tax|activation|file|medical|insurance|visa) (?:fees?|charges?)\b"]),
    ("advance", "Wants money before you get anything",
     "Once a stranger has your money, there is little you can do. Ask to pay on delivery.",
     30, False, ("advance-payment", "fake-facebook-shop"),
     [r"(?:অগ্রিম|অগ্রীম|এডভান্স|অ্যাডভান্স)", r"\b(?:advance|agrim)\b[^।!?\n]{0,25}?" + MONEY, r"\badvance payment\b|\bpay (?:first|in advance)\b",
      MONEY + r"[^।!?\n]{0,15}?\b(?:advance|agrim)\b", r"(?:সম্পূর্ণ|পুরো) (?:টাকা|পেমেন্ট) (?:আগে|অগ্রিম)",
      r"\b(?:age|aage) (?:bkash|nagad|taka|tk|payment|pay)\b", r"\b(?:bkash|nagad|taka|payment|pay) (?:age|aage)\b",
      r"আগে (?:বিকাশ|নগদ|টাকা|পেমেন্ট)|(?:বিকাশ|নগদ|টাকা|পেমেন্ট) আগে"]),
    ("ticket_resale", "Sells tickets privately",
     "Resold tickets are often fake or sold many times. Use the official counter, website or app.",
     20, False, ("fake-tickets",),
     [r"\b(?:ticket|tiket)s?\b[^।!?\n]{0,30}?\b(?:ache|available|for sale|sell|bikri|lagbe)\b", r"(?:টিকিট|টিকেট)[^।!?\n]{0,25}?(?:আছে|বিক্রি|লাগবে)"]),
    ("deposit_to_earn", "You must deposit money to earn or withdraw",
     "This is how task and investment scams take money. A real job pays you.",
     40, True, ("fake-job-task", "investment-mlm"),
     [r"(?:ডিপোজিট|জমা|রিচার্জ|বিনিয়োগ)[^।!?\n]{0,25}?(?:করতে হবে|করলে|করলেই|করুন)", r"\b(?:deposit|recharge|invest)\b[^।!?\n]{0,25}?\b(?:korte|korle|korun|koren|to (?:unlock|withdraw|earn|start|get)|required|first)\b",
      r"\bto (?:unlock|withdraw)\b[^।!?\n]{0,25}?\b(?:deposit|pay|recharge)\b"]),
    ("easy_income", "Promises easy daily income",
     "Small early payments build trust. Then the deposits begin.",
     35, False, ("fake-job-task",),
     [r"ঘরে বসে[^।!?\n]{0,30}?(?:আয়|ইনকাম|উপার্জন)", r"(?:প্রতিদিন|দৈনিক|দিনে)[^।!?\n]{0,25}?(?:আয়|ইনকাম)", r"\bghore bose\b[^।!?\n]{0,40}?\b(?:income|ay|aay|earn)\b",
      r"\b(?:earn|income|make)\b[^।!?\n]{0,25}?(?:per day|daily|a day|protidin|from home|every day)", r"\blike\b[^।!?\n]{0,15}?\b(?:youtube|videos?|facebook)\b[^।!?\n]{0,40}?\b(?:earn|income|taka|get)\b",
      r"\b(?:earn|income)\b[^।!?\n]{0,40}?\blik(?:e|ing)\b", r"\b(?:part[- ]time|online) (?:job|work)\b"]),
    ("chat_app", "Moves you to Telegram or WhatsApp",
     "Private groups hide the scammer and fill the room with fake members.",
     15, False, ("fake-job-task", "investment-mlm"),
     [r"(?:টেলিগ্রাম|হোয়াটসঅ্যাপ|হোয়াটসএপ)", r"\btelegram\b|\bt\.me/|\bwa\.me/|\bwhatsapp\b[^।!?\n]{0,20}?\b(?:join|group|contact|jogajog|message)\b"]),
    ("high_return", "Promises profit that no real business can",
     "Fixed high profit is paid from the next person's money until it stops.",
     45, True, ("investment-mlm",),
     [r"(?:দ্বিগুণ|ডাবল|তিনগুণ)", r"(?:নিশ্চিত|গ্যারান্টি|শতভাগ)[^।!?\n]{0,12}?(?:লাভ|মুনাফা|আয়|প্রফিট)", r"\b(?:double|triple) your (?:money|investment)\b|\btaka (?:double|digun)\b",
      r"\bguarante\w+ (?:profit|returns?|income)\b|\b\d{2,3} ?% (?:daily|weekly|monthly)? ?(?:profit|return)\b|\brisk[- ]free (?:profit|return)\b"]),
    ("blackmail", "Threatens to share private photos or videos",
     "Paying brings more demands. Keep the chat, stop replying, and tell someone you trust.",
     75, True, ("romance-blackmail", "loan-app"),
     [r"(?:ভিডিও|ছবি|ফটো)[^।!?\n]{0,25}?(?:ভাইরাল|ফাঁস|ছেড়ে দে|ছড়িয়ে|পাঠিয়ে দে)", r"\b(?:video|photo|chobi|pic)s?\b[^।!?\n]{0,30}?\b(?:viral|leak|expose|chere dib|chere dibo|sobar kache)\b",
      r"\b(?:leak|expose|share|send|post)\b[^।!?\n]{0,25}?\byour (?:private |nude |personal )?(?:videos?|photos?|pictures?)\b"]),
    ("secrecy", "Tells you to keep it secret",
     "Secrecy keeps you from the one person who would have said stop.",
     20, False, (),
     [r"কাউকে (?:বলবেন|বলবি|বলবে|জানাবেন|বলিস) ?না", r"গোপন রাখ", r"\bkauke bolben na\b|\bkauke bolis na\b|\bkauke bolio na\b",
      r"\b(?:don'?t|do not) tell (?:anyone|anybody|your)\b|\bkeep (?:this|it) (?:a )?secret\b"]),
    ("urgency", "Rushes you",
     "Real companies give you time to check.",
     12, False, (),
     [r"এখনই|এক্ষুনি|এখুনি|তাড়াতাড়ি|দ্রুত|আজকের মধ্যে|(?:\d+|এক|দুই) ?(?:ঘণ্টা|ঘন্টা|মিনিট)(?:র|ের)? মধ্যে",
      r"\b(?:ekhoni|ekhuni|akhoni|taratari|joldi|immediately|urgent(?:ly)?|right now|asap|last chance|act now|expires? (?:today|soon)|within \d+ (?:hours?|minutes?|mins?))\b"]),
    ("friend_money", "Asks for urgent money by message",
     "Accounts get stolen. Call the person on the number you already have before you send anything.",
     28, False, ("hacked-account",),
     [r"(?:জরুরি|জরুরী|খুব দরকার|বিপদে)[^।!?\n]{0,35}?(?:টাকা|হাজার)", r"(?:টাকা|হাজার)[^।!?\n]{0,30}?(?:খুব দরকার|জরুরি|ধার)",
      r"\b(?:joruri|dorkar|bipode|emergency|urgently?)\b[^।!?\n]{0,30}?\b(?:taka|tk|hajar|money)\b", r"\b(?:taka|tk|hajar)\b[^।!?\n]{0,25}?\b(?:dhar|khub dorkar|lend)\b",
      r"\bneed (?:some )?money\b[^।!?\n]{0,30}?\b(?:urgent|return|tonight|tomorrow)\b"]),
    ("send_money", "Tells you to send money",
     "Check the name on the account and ask someone you trust first.",
     15, False, (),
     [MONEY + r"[^।!?\n]{0,15}?(?:পাঠান|পাঠাও|বিকাশ করুন|নগদ করুন|সেন্ড মানি)", r"(?:সেন্ড মানি|বিকাশ|নগদ) করুন", r"\b(?:send ?money|bkash koren|bkash korun|taka pathan|cash ?out koren)\b",
      r"\bsend\b[^।!?\n]{0,12}?" + MONEY]),
    ("impersonation", "Claims to be from a company, bank or the police",
     "Anyone can say this. Hang up and call the official number yourself.",
     20, False, ("otp-pin-theft", "fake-customer-care"),
     [r"(?:বিকাশ|নগদ|রকেট|ব্যাংক|ডিজিএফআই|র‍্যাব|পুলিশ|কাস্টমস|গ্রামীণফোন|রবি)[^।!?\n]{0,15}?(?:অফিস থেকে|থেকে বলছি|হেড অফিস|কর্মকর্তা|এজেন্ট বলছি)", r"কাস্টমার কেয়ার (?:থেকে|বলছি)",
      r"\b(?:bkash|nagad|rocket|bank|police|gp|robi)\b[^।!?\n]{0,15}?\b(?:office theke|theke bolchi|head office|officer)\b",
      r"\b(?:i am|i'm|this is|calling|message) from (?:the )?(?:bkash|nagad|rocket|bank|police|customs|your bank)\b", r"\b(?:support|customer care|bank) (?:officer|agent|executive)\b"]),
    ("remote_app", "Wants you to install a screen-sharing app",
     "With this app they see your screen, your codes and your bank app.",
     40, False, ("fake-customer-care",),
     [r"\b(?:any ?desk|team ?viewer|rust ?desk|quick ?support|air ?droid)\b", r"এনিডেস্ক|টিমভিউয়ার"]),
    ("parcel", "Says a parcel is stuck",
     "Open the courier's own app or website yourself, not this link.",
     25, False, ("courier-customs",),
     [r"(?:পার্সেল|কুরিয়ার|প্যাকেজ)[^।!?\n]{0,30}?(?:আটকে|আটক|হোল্ড|স্থগিত)", r"\b(?:parcel|package|shipment|delivery)\b[^।!?\n]{0,30}?\b(?:on hold|held|stuck|pending|failed|suspended|atke)\b"]),
    ("instant_loan", "Offers an instant loan",
     "Loan apps like this copy your contacts and use them to threaten you.",
     28, False, ("loan-app",),
     [r"(?:মিনিটে|সহজে|ঝামেলা ছাড়া|জামানত ছাড়া)[^।!?\n]{0,20}?(?:লোন|ঋণ)", r"(?:লোন|ঋণ)[^।!?\n]{0,20}?(?:মিনিটে|কাগজ (?:ছাড়া|লাগবে না))",
      r"\b(?:instant|quick|easy|minute) (?:cash )?loan\b|\bloan\b[^।!?\n]{0,20}?\b(?:in \d+ minutes|without (?:documents|papers|guarantor))\b"]),
    ("visa_promise", "Guarantees a visa or a job abroad",
     "Nobody can guarantee a visa. Check the agency's licence with BMET.",
     32, False, ("visa-overseas",),
     [r"(?:ভিসা)[^।!?\n]{0,20}?(?:গ্যারান্টি|নিশ্চিত|১০০%|100%)", r"(?:গ্যারান্টি|নিশ্চিত|100%)[^।!?\n]{0,15}?ভিসা", r"(?:১০০|100) ?% ?(?:visa|ভিসা)",
      r"\b(?:visa)\b[^।!?\n]{0,15}?\bguarante\w*\b|\bguarante\w+ (?:work )?visa\b"]),
    ("betting", "Promotes betting",
     "Online betting is illegal in Bangladesh, and these sites do not pay large wins.",
     35, False, ("betting-app",),
     [r"(?:বেটিং|ক্যাসিনো|জুয়া)", r"\b(?:1xbet|casino|betting|aviator|jackpot|baji)\b"]),
    ("sim_trick", "Asks about your SIM",
     "The number printed on your SIM lets someone copy it and receive your codes.",
     40, True, ("sim-swap",),
     [r"সিম(?:ের|টি|)?[^।!?\n]{0,25}?(?:পিছনের|পেছনের|আপডেট|আপগ্রেড|৪জি|4জি|5জি)", r"\bsim\b[^।!?\n]{0,25}?\b(?:pichoner|serial|upgrade|update korte|back of)\b"]),
    ("card_details", "Asks for card details",
     "The numbers on your card are enough to spend from it.",
     60, True, ("atm-card",),
     [r"কার্ড(?:ের|)? ?(?:নম্বর|নাম্বার|তথ্য|পেছনের|পিছনের)[^।!?\n]{0,25}?(?:দিন|বলুন|পাঠান|দেন|আপডেট)", r"\bcard (?:number|details|info)\b[^।!?\n]{0,25}?\b(?:send|give|den|din|update|confirm|verify|bolen)\b",
      r"\b(?:send|give|update|confirm|verify)\b[^।!?\n]{0,20}?\bcard (?:number|details|info)\b"]),
    ("verify_link", "Tells you to log in or verify through a message",
     "Type the address yourself or use the app. Links in messages lead to copies.",
     22, False, ("otp-pin-theft",),
     [r"(?:লিংকে|লিঙ্কে) ক্লিক", r"\b(?:click|tap|open)\b[^।!?\n]{0,15}?\b(?:link|here|below)\b", r"\blink e click\b",
      r"\b(?:verify|update|confirm) (?:your )?(?:account|kyc|identity|information|address|details)\b"]),
    ("offer", "Uses a time-limited offer",
     "A deadline is there to stop you comparing prices.",
     6, False, ("fake-facebook-shop",),
     [r"(?:আজকের|সীমিত|ধামাকা) ?(?:সময়ের )?অফার", r"\b(?:limited|today'?s?|aj rat|last) (?:time )?offer\b|\boffer (?:ends|sesh)\b"]),
]
COMPILED = [(c, t, w, n, s, st, [_rx(p) for p in ps]) for c, t, w, n, s, st, ps in RULES]

# "Do not share your OTP", "PIN kauke den na": genuine warnings, the opposite of the trick.
NEG_BEFORE = _rx(r"(?:do not|don'?t|dont|never|not to|won'?t|কখনো|কখনই|কাউকে|kauke|kokhono)[^।.!?\n]{0,22}$")
NEG_AFTER = _rx(r"^[^।.!?\n]{0,6}?(?:\s|^)(?:না|na|nah|নিষেধ)(?:\W|$)")


def _negated(text, m):
    return bool(NEG_BEFORE.search(text[max(0, m.start() - 40):m.start()]) or NEG_BEFORE.search(m.group()[:-3])
                or NEG_AFTER.search(text[m.end():m.end() + 12]))


def message_signals(original: str) -> list[Signal]:
    n = normalise(original[:6000])
    signals = []
    for code, title, why, weight, strong, types, patterns in COMPILED:
        spans = []
        for rx in patterns:
            for m in rx.finditer(n.text):
                if code in {"ask_code", "card_details"} and _negated(n.text, m):
                    continue
                a, b = n.span(m.start(), m.end())
                if not any(x < b and a < y for x, y in spans):
                    spans.append((a, b))
                if len(spans) >= 3:
                    break
        if spans:
            signals.append(Signal(code, title, why, weight, strong, sorted(spans), types))
    return signals


def judge(signals: list[Signal]) -> Analysis:
    signals = sorted(signals, key=lambda s: -s.weight)
    score = sum(s.weight for s in signals)
    if score >= HIGH and any(s.strong for s in signals):
        level = "high"
    elif score >= CAREFUL:
        level = "careful"
    else:
        level = "none"
    votes = {}
    for s in signals:
        for rank, slug in enumerate(s.scam_types):
            votes[slug] = votes.get(slug, 0) + s.weight / (rank + 1)
    return Analysis(signals, score, level, sorted(votes, key=lambda k: -votes[k]))


def analyse(text: str) -> Analysis:
    return judge(message_signals(text or ""))
