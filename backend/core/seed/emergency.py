"""What to do in the first hour, in order. Shown on the site, kept offline in the phone app, printed in the evidence pack.

Contacts are not written here: they come from the database, where staff can change them.
Each step: slug, contact group, title, Bangla title, [(what to do, Bangla)], (what to say, Bangla)
"""

SAY_PAY = ("I was tricked. I sent [amount] taka from this number at [time]. The transaction ID is [ID]. Please stop the money and give me a complaint number.",
           "আমি প্রতারিত হয়েছি। এই নম্বর থেকে [সময়]-এ [টাকার পরিমাণ] টাকা পাঠিয়েছি। ট্রানজেকশন আইডি [আইডি]। টাকাটা আটকান এবং আমাকে একটি অভিযোগ নম্বর দিন।")

STEPS = [
    ("wallet", "provider", "Call your wallet company now", "এখনই ওয়ালেট কোম্পানিতে ফোন করুন", [
        ("Dial this number yourself. Do not use a number from an SMS or a Facebook page.", "এই নম্বরে নিজে ডায়াল করুন। এসএমএস বা ফেসবুক পেজের নম্বরে ফোন করবেন না।"),
        ("Ask them to stop the money. If it has not been taken out yet, they may be able to hold it.", "টাকাটা আটকাতে বলুন। টাকা এখনো তোলা না হলে তারা হয়তো আটকাতে পারবে।"),
        ("Ask for a complaint number and write it down.", "একটি অভিযোগ নম্বর চেয়ে নিন এবং লিখে রাখুন।")], SAY_PAY),
    ("bank", "provider", "Call your bank now", "এখনই ব্যাংকে ফোন করুন", [
        ("Use the number on the back of your card, or on the bank's own website.", "কার্ডের পেছনের নম্বর বা ব্যাংকের নিজের ওয়েবসাইটের নম্বর ব্যবহার করুন।"),
        ("Ask them to stop the transfer and to tell the bank that received it.", "ট্রান্সফার আটকাতে এবং যে ব্যাংকে টাকা গেছে তাদের জানাতে বলুন।"),
        ("Ask for a complaint number and write it down.", "একটি অভিযোগ নম্বর চেয়ে নিন এবং লিখে রাখুন।")], SAY_PAY),
    ("card", "provider", "Block your card now", "এখনই কার্ড বন্ধ করুন", [
        ("Call the number on the back of the card and ask them to block it.", "কার্ডের পেছনের নম্বরে ফোন করে কার্ড বন্ধ করতে বলুন।"),
        ("If your bank app can lock the card, lock it while you wait.", "ব্যাংকের অ্যাপে কার্ড লক করা গেলে অপেক্ষার সময় লক করুন।"),
        ("Say which payments were not yours, and ask how to dispute them.", "কোন লেনদেন আপনার নয় তা বলুন এবং আপত্তি জানানোর নিয়ম জেনে নিন।")], None),
    ("cash", "none", "Write down what you saw", "যা দেখেছেন লিখে ফেলুন", [
        ("Go somewhere safe first. Do not follow them.", "আগে নিরাপদ জায়গায় যান। তাদের পিছু নেবেন না।"),
        ("Write the place, the time, what they looked like, and any vehicle number, while you remember.", "মনে থাকতে থাকতে জায়গা, সময়, তাদের চেহারা ও গাড়ির নম্বর লিখে রাখুন।"),
        ("Ask nearby shops to keep their camera recording.", "আশপাশের দোকানকে ক্যামেরার রেকর্ডিং রেখে দিতে বলুন।")], None),
    ("crypto", "none", "Tell the exchange now", "এখনই এক্সচেঞ্জকে জানান", [
        ("If you paid from an exchange, open its own app and report the payment to support.", "এক্সচেঞ্জ থেকে টাকা দিলে তাদের নিজের অ্যাপে গিয়ে সাপোর্টে জানান।"),
        ("Save the wallet address and the transaction hash.", "ওয়ালেট ঠিকানা ও ট্রানজেকশন হ্যাশ সেভ করুন।"),
        ("Crypto payments usually cannot be reversed. Anyone who promises to get it back for a fee is a second scam.", "ক্রিপ্টো লেনদেন সাধারণত ফেরানো যায় না। ফি নিয়ে ফেরত আনার কথা যে বলে, সে আরেকজন প্রতারক।")], None),
    ("stop-pay", "danger", "Do not pay them", "তাদের টাকা দেবেন না", [
        ("Paying usually brings a second demand. Stop answering, but do not delete the chat.", "টাকা দিলে সাধারণত আবার চায়। উত্তর দেওয়া বন্ধ করুন, তবে চ্যাট মুছবেন না।"),
        ("It is not your fault. Tell one person you trust today.", "এটা আপনার দোষ নয়। আজই বিশ্বাস করেন এমন একজনকে বলুন।"),
        ("If someone may hurt you, or you may hurt yourself, call 999.", "কেউ আপনার ক্ষতি করতে পারে বা আপনি নিজের ক্ষতি করতে পারেন মনে হলে ৯৯৯-এ ফোন করুন।")], None),
    ("app", "provider", "Cut the phone off", "ফোনের সংযোগ কেটে দিন", [
        ("Turn off mobile data and Wi-Fi so the app cannot send anything more.", "মোবাইল ডেটা ও ওয়াই-ফাই বন্ধ করুন, যাতে অ্যাপটি আর কিছু পাঠাতে না পারে।"),
        ("Take a picture of the app's name, then remove the app.", "অ্যাপের নামের ছবি তুলে রাখুন, তারপর অ্যাপটি মুছে ফেলুন।"),
        ("From another phone, call your bank and wallet company and ask them to watch your account.", "অন্য ফোন থেকে ব্যাংক ও ওয়ালেট কোম্পানিকে ফোন করে অ্যাকাউন্টে নজর রাখতে বলুন।")], None),
    ("secure", "none", "Change your PIN and passwords", "পিন ও পাসওয়ার্ড বদলান", [
        ("Change your wallet PIN first, then your email, then Facebook and WhatsApp.", "আগে ওয়ালেটের পিন, তারপর ইমেইল, তারপর ফেসবুক ও হোয়াটসঅ্যাপের পাসওয়ার্ড বদলান।"),
        ("Turn on two-step login where you can.", "যেখানে সম্ভব টু-স্টেপ লগইন চালু করুন।"),
        ("Do not share any new code, even with someone who says they are helping.", "নতুন কোনো কোড কাউকে দেবেন না, সাহায্য করছে বললেও না।")], None),
    ("sim", "none", "Check your SIM", "সিম ঠিক আছে কি না দেখুন", [
        ("If your phone suddenly has no network, someone may have copied your SIM. Go to your operator's shop with your ID.", "হঠাৎ নেটওয়ার্ক চলে গেলে কেউ হয়তো আপনার সিম তুলে নিয়েছে। পরিচয়পত্র নিয়ে অপারেটরের দোকানে যান।"),
        ("Remove call forwarding: dial ##002# and press call.", "কল ফরওয়ার্ডিং বন্ধ করুন: ##002# লিখে কল চাপুন।")], None),
    ("save", "none", "Save the proof", "প্রমাণ রেখে দিন", [
        ("Take screenshots of the messages, their number or page, and the payment SMS.", "মেসেজ, তাদের নম্বর বা পেজ এবং টাকা পাঠানোর এসএমএসের স্ক্রিনশট নিন।"),
        ("Copy the link of the page or profile. Names can be changed later, links are harder to change.", "পেজ বা প্রোফাইলের লিংক কপি করুন। নাম পরে বদলানো যায়, লিংক বদলানো কঠিন।"),
        ("Do not delete the chat, and do not warn them.", "চ্যাট মুছবেন না এবং তাদের কিছু জানাবেন না।")], None),
    ("police", "police", "Tell the police", "পুলিশকে জানান", [
        ("File a general diary (GD) at your police station. You can also ask the cyber police.", "আপনার থানায় সাধারণ ডায়েরি (জিডি) করুন। সাইবার পুলিশের কাছেও যেতে পারেন।"),
        ("Take your proof and your ID. We can help you write the GD below.", "প্রমাণ ও পরিচয়পত্র সঙ্গে নিন। জিডি লিখতে আমরা নিচে সাহায্য করি।"),
        ("Keep the GD number. Your bank or wallet company may ask for it.", "জিডি নম্বর রেখে দিন। ব্যাংক বা ওয়ালেট কোম্পানি এটি চাইতে পারে।")], None),
    ("later", "regulator", "In the next days", "পরের কয়েক দিন", [
        ("If the bank or wallet company does not help, complain to Bangladesh Bank with your complaint number.", "ব্যাংক বা ওয়ালেট কোম্পানি সাহায্য না করলে অভিযোগ নম্বর দিয়ে বাংলাদেশ ব্যাংকে জানান।"),
        ("Someone may offer to get your money back for a fee. That is the same scam again.", "কেউ ফি নিয়ে টাকা ফেরত আনার কথা বলতে পারে। সেটা একই প্রতারণা, আবার।")], None),
]

# slug, label, Bangla label, payment method for finding the right helpline, steps in order
CHOICES = [
    ("bkash", "bKash", "বিকাশ", "bkash", ["wallet", "secure", "sim", "save", "police", "later"]),
    ("nagad", "Nagad", "নগদ", "nagad", ["wallet", "secure", "sim", "save", "police", "later"]),
    ("rocket", "Rocket", "রকেট", "rocket", ["wallet", "secure", "sim", "save", "police", "later"]),
    ("bank", "Bank transfer", "ব্যাংক ট্রান্সফার", "bank", ["bank", "secure", "save", "police", "later"]),
    ("card", "Card", "কার্ড", "card", ["card", "secure", "save", "police", "later"]),
    ("cash", "Cash", "নগদ টাকা হাতে", "cash", ["cash", "save", "police", "later"]),
    ("crypto", "Crypto", "ক্রিপ্টো", "crypto", ["crypto", "secure", "save", "police", "later"]),
    ("code", "I gave a code or PIN", "কোড বা পিন দিয়েছি", "", ["wallet", "secure", "sim", "save", "police", "later"]),
    ("app", "I installed an app or opened a link", "অ্যাপ ইনস্টল করেছি বা লিংকে ঢুকেছি", "", ["app", "secure", "sim", "save", "police", "later"]),
    ("threat", "Someone is threatening me", "কেউ হুমকি দিচ্ছে", "threat", ["stop-pay", "save", "secure", "police", "later"]),
]
