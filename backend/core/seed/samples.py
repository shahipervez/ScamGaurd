"""Invented stories, so the pages can be seen before anyone has written. All carry a "Sample" label.

No real person, number or shop is here. The only website uses the reserved .example ending.
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from core.crypto import keyed_hash
from core.models import District, SiteSetting
from scams.models import Identifier, ScamType
from stories.models import Comment, Reaction, Story, StoryCluster, StoryStep

SHOP = "http://cheap-phones.example"

# title, type, district, contact, paid by, amount, name, days ago, cluster, body, steps[(text, trick, could stop, tip)], reactions(same, helped, strong), comments
STORIES = [
    ("They knew my name, so I read out the code", "otp-pin-theft", "gazipur", "phone", "bkash", 18500, "", 2, "code",
     "A man called while I was cooking. He said he was from bKash and he already knew my name. He told me my account would close that day because of a "
     "new rule.\n\nThen a real code came to my phone. He asked me to read it out so he could 'keep the account open'. He was polite but he would not let "
     "me hang up. I read the code. By the time I opened the app, my balance was gone.\n\nI called 16247 ten minutes later. They locked the account, but "
     "the money had already moved.",
     [("He called and knew my name.", "authority", False, ""), ("He said my account would close today.", "fear", False, ""),
      ("A real code came. He asked me to read it out.", "code", True, "No company needs your code. This is the moment to hang up and call 16247 yourself."),
      ("He kept talking so I could not call anyone.", "isolation", False, ""), ("My balance was gone before I opened the app.", "none", False, "")],
     (14, 9, 6), [("Rafi", "My aunt got the same call last week. She hung up because of this story."), ("", "Stay strong. It is not your fault.")]),
    ("একই ফোন, এবার নগদের নামে", "otp-pin-theft", "cumilla", "phone", "nagad", 7200, "", 9, "code",
     "একজন ফোন করে বললেন তিনি নগদ অফিস থেকে বলছেন। আমার অ্যাকাউন্টে নাকি সমস্যা, আজকেই বন্ধ হয়ে যাবে। তারপর মোবাইলে একটা কোড এলো, উনি সেটা বলতে বললেন।\n\n"
     "আমি কোডটা বলে দিলাম। দুই মিনিট পরে দেখি টাকা নেই। পরে বুঝলাম, অফিস থেকে কেউ কখনো কোড চায় না।",
     [("নগদ অফিসের পরিচয় দিয়ে ফোন করলেন।", "authority", False, ""), ("বললেন অ্যাকাউন্ট আজকেই বন্ধ হবে।", "fear", False, ""),
      ("মোবাইলে আসা কোডটা বলতে বললেন।", "code", True, "কোড চাইলে ফোন কেটে দিন, নিজে ১৬১৬৭ নম্বরে ফোন করুন।")],
     (8, 3, 4), []),
    ("Telegram job: small payments first, then everything", "fake-job-task", "dhaka", "telegram", "bkash", 64000, "Nila", 4, None,
     "Someone added me to a Telegram group. The work was easy: like videos and get paid. On the first day they really sent me 300 taka. The next day I "
     "got 800.\n\nThen they said the bigger tasks needed a deposit. I paid 2,000 and got 2,900 back. After that I paid 15,000. Now the app showed a "
     "balance of 90,000 but I could not take it out. They said I had to pay tax first. I paid that too. Then the group disappeared.",
     [("I was added to a group and offered easy work.", "greed", False, ""), ("They paid me small amounts so I would believe them.", "trust", False, ""),
      ("They asked for a deposit before the next task.", "small_yes", True, "A real job pays you. The first time you must pay to work, stop."),
      ("The app showed a large balance I could not withdraw.", "sunk_cost", False, ""), ("They asked for 'tax' to release it, then vanished.", "sunk_cost", False, "")],
     (22, 17, 5), [("", "The fake balance on the screen is what kept me paying too.")]),
    ("The phone shop with 40,000 likes sent me soap", "fake-facebook-shop", "chattogram", "facebook", "nagad", 12900, "", 6, None,
     "The page had thousands of likes and a very good price for a phone. They said the offer ended that night and full payment was needed to confirm.\n\n"
     "A parcel came three days later. There was a bar of soap inside. When I wrote to the page, they blocked me. Later I saw that the page used to have "
     "a different name.",
     [("I saw a boosted post with a very low price.", "greed", False, ""), ("They said the offer ended that night.", "urgency", False, ""),
      ("They wanted full payment to confirm the order.", "small_yes", True, "Ask for cash on delivery and open the box in front of the rider."),
      ("The parcel had soap in it. They blocked me.", "none", False, "")],
     (11, 6, 2), [("Tuhin", "Check Page transparency. It shows old page names.")]),
    ("I sent back money that never came", "wrong-transfer", "rajshahi", "phone", "bkash", 5000, "", 12, None,
     "I got an SMS that 5,000 taka had come to my wallet. A minute later a worried man called and said he had sent it by mistake, it was for his "
     "mother's medicine.\n\nI felt sorry for him and sent 5,000 back. Then I looked at my balance. The first 5,000 had never arrived. The SMS was from a "
     "normal phone number.",
     [("An SMS said money had arrived.", "trust", False, ""), ("He called, upset, and asked for it back quickly.", "urgency", True, "Open the app and look at your real balance before you do anything."),
      ("I sent my own money.", "none", False, "")],
     (9, 12, 3), []),
    ("A visa agent, a stamp and an empty office", "visa-overseas", "sylhet", "in_person", "cash", 320000, "", 20, None,
     "A man in our area said he could send my brother abroad to work in a hotel. He showed us papers with stamps and photos of people he had 'sent'. "
     "He said there were only two places left.\n\nWe paid in three parts. Each time there was a new fee: medical, ticket, embassy. The visa he gave us "
     "was fake. When we went to his office it was empty.",
     [("He was known in the area and showed stamped papers.", "authority", False, ""), ("Only two places were left, he said.", "urgency", False, ""),
      ("A new fee came every few weeks.", "sunk_cost", True, "Check the recruiting licence with BMET before the first payment, and pay only through a bank."),
      ("The visa was fake and the office was empty.", "none", False, "")],
     (6, 5, 9), []),
]


@transaction.atomic
def create():
    if Story.objects.filter(is_sample=True).exists():
        return
    now, clusters, first = timezone.now(), {}, None
    for n, (title, slug, district, contact, paid, amount, name, days, cluster, body, steps, reactions, comments) in enumerate(STORIES):
        if cluster and cluster not in clusters:
            clusters[cluster] = StoryCluster.objects.create()
        when = now - timedelta(days=days)
        story = Story.objects.create(
            private_title=title, private_body=body, public_title=title, public_body=body, status="published", published_at=when, is_sample=True,
            language="bn" if title[0] > "\u0900" else "en", scam_type=ScamType.objects.get(slug=slug), contact_way=contact, payment_method=paid,
            amount_lost=amount, district=District.objects.get(slug=district), incident_date=(when - timedelta(days=5)).date(), display_name=name,
            reporter_key=f"sample-writer-{n}", tracking_hash=keyed_hash("sample", str(n)), cluster=clusters.get(cluster))
        StoryStep.objects.bulk_create(StoryStep(story=story, order=i, public_text=a, trick=b, could_stop=c, stop_tip=d) for i, (a, b, c, d) in enumerate(steps))
        Reaction.objects.bulk_create(Reaction(story=story, kind=k, sender_key=f"sample-{k}-{i}") for k, total in
                                     zip(("same", "helped", "strong"), reactions, strict=True) for i in range(total))
        Comment.objects.bulk_create(Comment(story=story, display_name=who, private_body=text, public_body=text, status="approved", sender_key=f"sample-{i}")
                                    for i, (who, text) in enumerate(comments))
        if slug == "fake-facebook-shop":
            row = Identifier.for_value("link", SHOP)
            for i in range(3):
                row.reports.create(story=story, reporter_key=f"sample-{i}", status="approved")
        first = first or story
    site = SiteSetting.load()
    if not site.featured_story:
        site.featured_story = first
        site.save()


@transaction.atomic
def remove():
    rows = Story.objects.filter(is_sample=True)
    n = rows.count()
    rows.delete()
    StoryCluster.objects.filter(stories=None).delete()
    Identifier.objects.filter(reports=None, lookup=Identifier.key("link", SHOP)).delete()
    return n
