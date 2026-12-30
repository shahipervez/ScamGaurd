# name | Bangla | division | lat | lon (district headquarters)
DISTRICTS = """
Bagerhat|বাগেরহাট|Khulna|22.66|89.79
Bandarban|বান্দরবান|Chattogram|22.20|92.22
Barguna|বরগুনা|Barishal|22.16|90.13
Barishal|বরিশাল|Barishal|22.70|90.37
Bhola|ভোলা|Barishal|22.69|90.65
Bogura|বগুড়া|Rajshahi|24.85|89.37
Brahmanbaria|ব্রাহ্মণবাড়িয়া|Chattogram|23.96|91.11
Chandpur|চাঁদপুর|Chattogram|23.23|90.67
Chapainawabganj|চাঁপাইনবাবগঞ্জ|Rajshahi|24.60|88.27
Chattogram|চট্টগ্রাম|Chattogram|22.36|91.78
Chuadanga|চুয়াডাঙ্গা|Khulna|23.64|88.84
Cox's Bazar|কক্সবাজার|Chattogram|21.44|92.01
Cumilla|কুমিল্লা|Chattogram|23.46|91.18
Dhaka|ঢাকা|Dhaka|23.81|90.41
Dinajpur|দিনাজপুর|Rangpur|25.63|88.64
Faridpur|ফরিদপুর|Dhaka|23.61|89.84
Feni|ফেনী|Chattogram|23.02|91.40
Gaibandha|গাইবান্ধা|Rangpur|25.33|89.53
Gazipur|গাজীপুর|Dhaka|24.00|90.43
Gopalganj|গোপালগঞ্জ|Dhaka|23.01|89.83
Habiganj|হবিগঞ্জ|Sylhet|24.37|91.42
Jamalpur|জামালপুর|Mymensingh|24.94|89.94
Jashore|যশোর|Khulna|23.17|89.21
Jhalokathi|ঝালকাঠি|Barishal|22.64|90.20
Jhenaidah|ঝিনাইদহ|Khulna|23.54|89.17
Joypurhat|জয়পুরহাট|Rajshahi|25.10|89.02
Khagrachhari|খাগড়াছড়ি|Chattogram|23.12|91.98
Khulna|খুলনা|Khulna|22.82|89.55
Kishoreganj|কিশোরগঞ্জ|Dhaka|24.44|90.78
Kurigram|কুড়িগ্রাম|Rangpur|25.81|89.64
Kushtia|কুষ্টিয়া|Khulna|23.90|89.12
Lakshmipur|লক্ষ্মীপুর|Chattogram|22.94|90.83
Lalmonirhat|লালমনিরহাট|Rangpur|25.92|89.45
Madaripur|মাদারীপুর|Dhaka|23.17|90.19
Magura|মাগুরা|Khulna|23.49|89.42
Manikganj|মানিকগঞ্জ|Dhaka|23.86|90.00
Meherpur|মেহেরপুর|Khulna|23.76|88.63
Moulvibazar|মৌলভীবাজার|Sylhet|24.48|91.77
Munshiganj|মুন্সিগঞ্জ|Dhaka|23.54|90.53
Mymensingh|ময়মনসিংহ|Mymensingh|24.75|90.41
Naogaon|নওগাঁ|Rajshahi|24.80|88.93
Narail|নড়াইল|Khulna|23.17|89.50
Narayanganj|নারায়ণগঞ্জ|Dhaka|23.62|90.50
Narsingdi|নরসিংদী|Dhaka|23.92|90.72
Natore|নাটোর|Rajshahi|24.42|88.99
Netrokona|নেত্রকোনা|Mymensingh|24.88|90.73
Nilphamari|নীলফামারী|Rangpur|25.93|88.86
Noakhali|নোয়াখালী|Chattogram|22.87|91.10
Pabna|পাবনা|Rajshahi|24.00|89.24
Panchagarh|পঞ্চগড়|Rangpur|26.33|88.55
Patuakhali|পটুয়াখালী|Barishal|22.36|90.33
Pirojpur|পিরোজপুর|Barishal|22.58|89.97
Rajbari|রাজবাড়ী|Dhaka|23.76|89.64
Rajshahi|রাজশাহী|Rajshahi|24.37|88.60
Rangamati|রাঙ্গামাটি|Chattogram|22.65|92.18
Rangpur|রংপুর|Rangpur|25.74|89.25
Satkhira|সাতক্ষীরা|Khulna|22.72|89.07
Shariatpur|শরীয়তপুর|Dhaka|23.24|90.35
Sherpur|শেরপুর|Mymensingh|25.02|90.02
Sirajganj|সিরাজগঞ্জ|Rajshahi|24.45|89.70
Sunamganj|সুনামগঞ্জ|Sylhet|25.07|91.40
Sylhet|সিলেট|Sylhet|24.90|91.87
Tangail|টাঙ্গাইল|Dhaka|24.25|89.92
Thakurgaon|ঠাকুরগাঁও|Rangpur|26.03|88.46
""".strip().splitlines()

# name, name_bn, number, group, purpose, purpose_bn, payment_method, source_url, checked. Empty source = not confirmed yet
PAY = ("Ask them to stop the payment and secure your account.", "টাকা আটকাতে এবং অ্যাকাউন্ট সুরক্ষিত করতে বলুন।")
CYBER = ("Report online and mobile banking fraud.", "অনলাইন ও মোবাইল ব্যাংকিং প্রতারণার অভিযোগ জানান।")
CONTACTS = [
    ("National emergency line", "জাতীয় জরুরি সেবা", "999", "danger", "Police, fire and ambulance. Call if you are in danger now.",
     "পুলিশ, ফায়ার সার্ভিস ও অ্যাম্বুলেন্স। এখনই বিপদে থাকলে ফোন করুন।", "", "https://fireservice.gov.bd/", "2026-12-25"),
    ("bKash", "বিকাশ", "16247", "provider", *PAY, "bkash", "https://www.bkash.com/en/customer-service/contact-us", "2026-12-25"),
    ("Nagad", "নগদ", "16167", "provider", *PAY, "nagad", "https://nagad.com.bd/en/contact/", "2026-12-25"),
    ("Rocket", "রকেট", "16216", "provider", *PAY, "rocket", "https://www.dutchbanglabank.com/electronic-banking/debit-cards.html", "2026-12-25"),
    ("Bangladesh Bank", "বাংলাদেশ ব্যাংক", "16236", "regulator", "Complain about a bank or mobile wallet that did not help you.",
     "ব্যাংক বা মোবাইল ওয়ালেট সাহায্য না করলে অভিযোগ করুন।", "", "https://www.bb.org.bd/en/index.php", "2026-12-25"),
    ("CID Cyber Police Centre", "সিআইডি সাইবার পুলিশ সেন্টার", "01320010148", "police", *CYBER, "",
     "https://dss.barisal.gov.bd/pages/news/6a4a2e8cdfa702faca0d0010", "2026-12-25"),
    ("CID Cyber Police Centre (second line)", "সিআইডি সাইবার পুলিশ সেন্টার (দ্বিতীয় নম্বর)", "01320010146", "police", *CYBER, "", "", None),
    ("CID Cyber Police Centre (third line)", "সিআইডি সাইবার পুলিশ সেন্টার (তৃতীয় নম্বর)", "01320010147", "police", *CYBER, "", "", None),
    ("Police Cyber Support for Women", "পুলিশ সাইবার সাপোর্ট ফর উইমেন", "01320000888", "women", "Harassment, fake profiles and blackmail against women. Staffed by women.",
     "নারীদের হয়রানি, ভুয়া প্রোফাইল ও ব্ল্যাকমেইলের অভিযোগ। নারী পুলিশ সদস্যরা কথা বলেন।", "",
     "https://police.portal.gov.bd/pages/static-pages/6922df86933eb65569e228c0", "2026-12-25"),
]

# label, value, period, publisher, source_url, source_date. Read in the document itself, on the date in docs/SOURCES.md
BFIU = ("Bangladesh Financial Intelligence Unit, annual report 2024-25", "https://www.bb.org.bd/pub/annual/bfiu/annual%20report%202024%202025.pdf", "2026-06-18")
OFFICIAL = [
    ("Suspicious transactions and activities reported by banks, wallets and others. Not all are scams", "30,199", "July 2024 to June 2025", *BFIU),
    ("The same count, one year earlier", "17,345", "July 2023 to June 2024", *BFIU),
]

# slug, name, kind, address, region, trusted, enabled, interval, note. Results of testing: docs/SOURCES.md
SOURCES = [
    ("prothom-alo", "Prothom Alo", "rss", "https://www.prothomalo.com/feed/", "bd", True, True, 60, ""),
    ("prothom-alo-en", "Prothom Alo English", "rss", "https://en.prothomalo.com/feed/", "bd", True, True, 60, ""),
    ("tbs-crime", "The Business Standard", "rss", "https://www.tbsnews.net/bangladesh/crime/rss.xml", "bd", True, True, 60, "robots.txt asks for 10 seconds between requests."),
    ("dhaka-tribune", "Dhaka Tribune", "rss", "https://www.dhakatribune.com/feed/", "bd", True, True, 60, ""),
    ("ittefaq", "Ittefaq", "rss", "https://www.ittefaq.com.bd/feed/", "bd", True, True, 60, ""),
    ("independent-tv", "Independent TV", "rss", "https://www.itvbd.com/feed/", "bd", True, True, 60, ""),
    ("dismislab", "Dismislab", "rss", "https://dismislab.com/feed/", "bd", True, True, 180, "Fact-checks and scam research."),
    ("dismislab-en", "Dismislab English", "rss", "https://en.dismislab.com/feed/", "bd", True, True, 180, ""),
    ("bdnews24", "bdnews24.com", "news_sitemap", "https://bdnews24.com/news_sitemap.xml", "bd", True, True, 60, ""),
    ("jamuna-tv", "Jamuna TV", "news_sitemap", "https://www.jamuna.tv/news_sitemap.xml", "bd", True, False, 60, "Its bot check refuses our crawler (403). Ask them for access."),
    ("samakal", "Samakal", "news_sitemap", "https://samakal.com/news_sitemap.xml", "bd", True, True, 60, ""),
    ("jugantor", "Jugantor", "news_sitemap", "https://www.jugantor.com/news_sitemap.xml", "bd", True, True, 60, "RSS refuses crawlers; the sitemap allows them."),
    ("ftc", "FTC Consumer Alerts", "rss", "https://consumer.ftc.gov/blog/gd-rss.xml", "world", True, True, 360, ""),
    ("gdelt", "GDELT", "gdelt", "(scam OR fraud OR bkash) sourcecountry:BG", "bd", False, False, 180, "Works, but returns few Bangladeshi results."),
    ("daily-star", "The Daily Star", "rss", "https://www.thedailystar.net/rss.xml", "bd", True, False, 60, "Feed was stale when tested: newest item June 2026."),
    ("kaler-kantho", "Kaler Kantho", "rss", "https://www.kalerkantho.com/rss.xml", "bd", True, False, 60, "Refuses our crawler (403)."),
    ("channel-24", "Channel 24", "news_sitemap", "", "bd", True, False, 60, "Its sitemap has no headlines."),
    ("somoy-tv", "Somoy TV", "rss", "", "bd", True, False, 60, "No feed found."),
    ("rumor-scanner", "Rumor Scanner", "rss", "", "bd", True, False, 60, "Its sitemap has no headlines."),
    ("bgd-cirt", "BGD e-GOV CIRT", "rss", "", "bd", True, False, 60, "No feed found."),
    ("scamwatch", "Scamwatch Australia", "rss", "", "world", True, False, 360, "Refuses our crawler (403)."),
    ("yt-jamuna", "Jamuna TV on YouTube", "youtube_channel", "@JamunaTVbd", "bd", True, True, 60, "Check the handle once a key is connected."),
    ("yt-somoy", "Somoy TV on YouTube", "youtube_channel", "@somoynews360", "bd", True, True, 60, "Check the handle once a key is connected."),
    ("yt-independent", "Independent TV on YouTube", "youtube_channel", "@IndependentTelevision", "bd", True, True, 60, "Home of Talash. Check the handle once a key is connected."),
    ("yt-channel24", "Channel 24 on YouTube", "youtube_channel", "@channel24digital", "bd", True, True, 60, "Check the handle once a key is connected."),
    ("yt-search", "YouTube keyword search", "youtube_search",
     "বিকাশ প্রতারণা|অনলাইন প্রতারণা|telegram task scam bangladesh|ভুয়া চাকরি প্রতারণা|bkash scam|বিদেশ পাঠানোর নামে প্রতারণা|loan app scam bangladesh|মোবাইল ব্যাংকিং প্রতারক",
     "bd", False, True, 120, "One keyword per run, in turn. 12 of the 100 daily searches."),
    ("facebook-links", "Links people paste", "manual", "", "bd", False, True, 60, "Shown in Facebook's own post frame. Always reviewed."),
    ("video-archive", "Videos and posts we looked up", "manual", "", "bd", False, True, 60, "From core/seed/archive.json, through the import_archive command."),
    ("facebook-pages", "Facebook pages", "facebook_page", "", "bd", False, False, 60, "Needs Page Public Content Access from Meta."),
]
