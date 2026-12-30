"""Where to report outside Bangladesh, and what to keep. For Bangladesh the emergency pages hold the full steps.

Every address below was found on an official or major news page on 31 December 2026; docs/SOURCES.md lists them.
Rules differ by state and change. The page says so, and never promises that money comes back.
"""

CHECKED = "2026-12-31"

# code, name, Bangla name, [(who, address, number, what it is for, Bangla)]
COUNTRIES = [
    ("bd", "Bangladesh", "বাংলাদেশ", []),
    ("in", "India", "ভারত", [
        ("National Cyber Crime Reporting Portal", "https://cybercrime.gov.in", "1930", "If money was taken. Call first, then report online.", "টাকা চলে গেলে। আগে ফোন করুন, তারপর অনলাইনে জানান।"),
        ("Sanchar Saathi (Chakshu)", "https://sancharsaathi.gov.in/sfc/", "", "For a suspicious call, SMS or WhatsApp message when no money was lost.", "টাকা যায়নি, কিন্তু কল, এসএমএস বা হোয়াটসঅ্যাপ মেসেজ সন্দেহজনক হলে।")]),
    ("my", "Malaysia", "মালয়েশিয়া", [
        ("National Scam Response Centre", "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline", "997", "If money was taken. Call within 24 hours. The line is open day and night.", "টাকা চলে গেলে। ২৪ ঘণ্টার মধ্যে ফোন করুন। দিনরাত খোলা।"),
        ("Semak Mule (police)", "https://semakmule.rmp.gov.my", "", "Check a phone number, bank account or company name before you pay.", "টাকা দেওয়ার আগে ফোন নম্বর, ব্যাংক অ্যাকাউন্ট বা কোম্পানির নাম দেখে নিন।")]),
    ("sa", "Saudi Arabia", "সৌদি আরব", [
        ("Fraud messages", "https://new.cst.gov.sa/en/knowledge-center/user-awareness/catch-the-phish-2", "330330", "Forward a fraud SMS to this number.", "প্রতারণার এসএমএস এই নম্বরে ফরওয়ার্ড করুন।"),
        ("National platform (Absher, Kollona Amn)", "https://my.gov.sa", "", "Report a cyber crime to Public Security.", "সাইবার অপরাধ পাবলিক সিকিউরিটিকে জানান।")]),
    ("ae", "United Arab Emirates", "সংযুক্ত আরব আমিরাত", [
        ("Government list of cyber crime channels", "https://u.ae/en/information-and-services/justice-safety-and-the-law/cyber-safety-and-digital-security/report-cybercrimes-online", "", "Choose your emirate: Dubai Police eCrime, Abu Dhabi Police Aman and others.", "আপনার আমিরাত বেছে নিন: দুবাই পুলিশ ই-ক্রাইম, আবুধাবি পুলিশ আমান ও অন্যান্য।")]),
    ("sg", "Singapore", "সিঙ্গাপুর", [
        ("ScamShield", "https://www.scamshield.gov.sg", "1799", "Ask whether something is a scam. A report here is not a police report.", "কিছু প্রতারণা কি না জিজ্ঞেস করুন। এখানে জানানো মানে পুলিশে অভিযোগ নয়।")]),
    ("gb", "United Kingdom", "যুক্তরাজ্য", [
        ("Report Fraud", "https://www.reportfraud.police.uk", "0300 123 2040", "England, Wales and Northern Ireland. In Scotland call the police on 101.", "ইংল্যান্ড, ওয়েলস ও উত্তর আয়ারল্যান্ড। স্কটল্যান্ডে ১০১ নম্বরে পুলিশকে ফোন করুন।")]),
    ("us", "United States", "যুক্তরাষ্ট্র", [
        ("FBI Internet Crime Complaint Center", "https://www.ic3.gov", "", "Crime that happened online. IC3 never contacts you first.", "অনলাইনে ঘটা অপরাধ। আইসি৩ কখনো নিজে থেকে যোগাযোগ করে না।"),
        ("Federal Trade Commission", "https://reportfraud.ftc.gov", "", "Any scam. The site can be closed during a government shutdown.", "যেকোনো প্রতারণা। সরকারি শাটডাউনের সময় সাইটটি বন্ধ থাকতে পারে।")]),
    ("au", "Australia", "অস্ট্রেলিয়া", [
        ("Scamwatch", "https://www.scamwatch.gov.au/report-a-scam", "", "Any scam. A report here is not a police report.", "যেকোনো প্রতারণা। এখানে জানানো মানে পুলিশে অভিযোগ নয়।")]),
    ("other", "Another country", "অন্য দেশ", []),
]

PROVIDER = {
    "wallet": ("Call your wallet company first. Use the number inside its app.", "আগে ওয়ালেট কোম্পানিতে ফোন করুন। তাদের অ্যাপের ভেতরের নম্বর ব্যবহার করুন।"),
    "bank": ("Call your bank first. Ask them to stop or recall the transfer.", "আগে ব্যাংকে ফোন করুন। ট্রান্সফার আটকাতে বা ফেরত চাইতে বলুন।"),
    "card": ("Call the number on the back of the card. Block it and ask to dispute the payment.", "কার্ডের পেছনের নম্বরে ফোন করুন। কার্ড বন্ধ করুন এবং লেনদেনে আপত্তি জানান।"),
    "remittance": ("Call the money transfer company at once. A transfer nobody has collected can sometimes be cancelled.", "এখনই মানি ট্রান্সফার কোম্পানিতে ফোন করুন। টাকা কেউ না তুলে থাকলে কখনো কখনো বাতিল করা যায়।"),
    "crypto": ("Report the payment to the exchange. It usually cannot be reversed.", "এক্সচেঞ্জকে জানান। এই লেনদেন সাধারণত ফেরানো যায় না।"),
    "none": ("If you gave a code or password, change it now and tell the company.", "কোড বা পাসওয়ার্ড দিয়ে থাকলে এখনই বদলান এবং কোম্পানিকে জানান।"),
}
KEEP = {
    "shopping": [("The listing, the page address and the seller's messages", "বিজ্ঞাপন, পেজের ঠিকানা ও বিক্রেতার মেসেজ"), ("The payment receipt with its transaction ID", "ট্রানজেকশন আইডিসহ টাকা পাঠানোর রসিদ"), ("Photos of what arrived, if anything did, with the label", "কিছু এসে থাকলে লেবেলসহ তার ছবি")],
    "impersonation": [("The number or address that contacted you, and the time", "যে নম্বর বা ঠিকানা থেকে যোগাযোগ করেছে, আর সময়"), ("What they said they were, in their words", "তারা নিজেদের কী বলেছে, তাদের কথায়"), ("The code message, if a code was sent", "কোড এসে থাকলে সেই মেসেজ")],
    "job": [("The job post and the group or channel name", "চাকরির পোস্ট এবং গ্রুপ বা চ্যানেলের নাম"), ("Every deposit, with number, time and amount", "প্রতিটি জমার নম্বর, সময় ও পরিমাণ"), ("The website or app where your balance was shown", "যে ওয়েবসাইট বা অ্যাপে ব্যালান্স দেখাত")],
    "threat": [("The messages and the profile address. Do not delete them", "মেসেজ ও প্রোফাইলের ঠিকানা। মুছবেন না"), ("The payment details they gave, without paying again", "তারা যে নম্বরে টাকা চেয়েছে, তবে আর টাকা দেবেন না"), ("The name of one person you trust, told today", "আজই একজন বিশ্বস্ত মানুষকে জানান")],
}
MARKET = ("Report the page, post or seller on the site where you found it. Save its address first.", "যে সাইটে পেয়েছেন সেখানে পেজ, পোস্ট বা বিক্রেতাকে রিপোর্ট করুন। আগে ঠিকানা সেভ করুন।")
WARNING = ("Nobody can promise to get the money back. Anyone who asks for a fee to recover it is a second scam.", "টাকা ফেরত আসবেই, এমন কথা কেউ দিতে পারে না। ফেরত আনতে যে ফি চায়, সে আরেকটি প্রতারণা।")
