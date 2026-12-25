"""What happens to a story: received, checked for abuse, prepared for a moderator, published or not."""
import re
import secrets
import unicodedata
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from checker.rules import message_signals
from core.crypto import keyed_hash
from core.models import audit
from core.privacy import personal_kinds, redact
from core.text import extract, language_of, normalise
from scams.models import REPORT_LIFETIME, Identifier, IdentifierReport

from . import evidence as pictures
from .models import Reaction, Story, StoryCluster, StoryStep

BURST = 5  # this many reports of one number in a day looks organised

# A person who lost money is the next target. These offers get a warning flag for the moderator.
RECOVERY = re.compile(
    r"(?:recover|get back|refund|ফেরত|উদ্ধার|ferot|uddhar)[^।.!?\n]{0,60}(?:contact|inbox|whats ?app|telegram|call|dm|hacker|agent|যোগাযোগ|ইনবক্স|হোয়াটসঅ্যাপ|jogajog)"
    r"|(?:contact|inbox|whats ?app|telegram|hacker|যোগাযোগ|ইনবক্স|হোয়াটসঅ্যাপ|jogajog)[^।.!?\n]{0,60}(?:recover|get back|refund|ফেরত|উদ্ধার|ferot|uddhar)", re.I)


def tracking_hash(token):
    return keyed_hash("tracking", token or "")


def words(text):
    return set(re.findall(r"[\w\u0980-\u09ff]{2,}", normalise(text).text))


def alike(a, b):
    a, b = words(a), words(b)
    return len(a & b) / len(a | b) if len(a) >= 6 and len(b) >= 6 else 0


def flags_for(text):
    out = [f"Contains: {k.replace('_', ' ')}" for k in personal_kinds(text)]
    if RECOVERY.search(normalise(text).text):
        out.append("May be a recovery scam")
    return out


# --- drafting the autopsy ---

TRICK_OF = {
    "ask_code": "code", "card_details": "code", "account_threat": "fear", "blackmail": "fear", "sim_trick": "code", "sent_by_mistake": "trust",
    "return_money": "urgency", "prize": "greed", "easy_income": "greed", "high_return": "greed", "deposit_to_earn": "sunk_cost", "fee_first": "small_yes",
    "advance": "small_yes", "secrecy": "secrecy", "urgency": "urgency", "offer": "urgency", "friend_money": "trust", "impersonation": "authority",
    "remote_app": "authority", "chat_app": "isolation", "parcel": "authority", "instant_loan": "greed", "visa_promise": "greed", "betting": "greed",
}


# People retell a scam in the past tense, which the message rules are not written for. Only used to draft.
RETOLD = [(trick, re.compile(unicodedata.normalize("NFKC", rx), re.I)) for trick, rx in (
    ("code", r"\b(?:otp|pin|cvv|password)\b|\bcode\b|কোড|পিন|ওটিপি|পাসওয়ার্ড"),
    ("small_yes", r"\badvance\b|\bdeposit\b|\bbooking\b|\bogrim\b|অগ্রিম|বুকিং|জামানত"),
    ("sunk_cost", r"\btax\b|(?:new|another|more|extra) (?:fee|payment|charge)|ট্যাক্স|আরও টাকা|আরো টাকা"),
    ("fear", r"\b(?:close|closed|block|blocked|suspend\w*|arrest\w*|police|court|viral)\b(?! me)|বন্ধ হয়ে|বন্ধ হবে|গ্রেফতার|গ্রেপ্তার|মামলা|ভাইরাল"),
    ("secrecy", r"\b(?:not|don't|do not) tell\b|\bsecret\b|কাউকে (?:না|বলবেন)|গোপন"),
    ("urgency", r"\btoday\b|\bright now\b|\bquickly\b|\bhurry\b|\btonight\b|that night|another buyer|only \w+ (?:left|places|seats)|আজকেই|আজই|তাড়াতাড়ি|দ্রুত"),
    ("authority", r"\b(?:from|of) (?:the )?(?:bkash|nagad|rocket|bank|police|office|customs|company)\b|\bofficer\b|\bagent\b|অফিস থেকে|অফিসার|ব্যাংক থেকে|পরিচয়"),
    ("greed", r"\bprofit\b|\bcheap\b|low price|\bdouble\b|\bprize\b|\bbonus\b|\bearn\w*\b|কম দামে|লাভ|পুরস্কার|আয়"),
    ("trust", r"\bfriend\b|\btrust\w*\b|believed|বন্ধু|বিশ্বাস"),
)]
STOPPABLE = ("code", "small_yes", "sunk_cost", "urgency")


def _trick(sentence):
    found = [TRICK_OF[x.code] for x in message_signals(sentence) if x.code in TRICK_OF]
    text = normalise(sentence).text
    return found[0] if found else next((trick for trick, rx in RETOLD if rx.search(text)), "none")


def draft_steps(text):
    """A first draft of the timeline from the story's own sentences. A moderator corrects it."""
    sentences = [s.strip() for s in re.split(r"(?<=[।.!?])\s+|\n+", text) if len(s.strip()) > 8][:8]
    steps = []
    for s in sentences:
        steps.append({"public_text": s[:400], "trick": _trick(s), "could_stop": False, "stop_tip": ""})
    first = next((s for s in steps if s["trick"] in STOPPABLE), None) or next((s for s in steps if s["trick"] != "none"), None)
    if first:
        first["could_stop"] = True
    return steps


# --- receiving ---

def _story_flags(story, text):
    flags = flags_for(text)
    recent = Story.objects.exclude(pk=story.pk).filter(created_at__gt=timezone.now() - timedelta(days=60), is_sample=False).order_by("-created_at")[:200]
    twin = next((s for s in recent if alike(text, s.private_body) > 0.7), None)
    if twin:
        flags.append(f"Nearly the same text as {twin.public_id}")
    author = story.author
    if author and author.date_joined > timezone.now() - timedelta(hours=1):
        flags.append("New account")
    return flags, twin


def report_identifiers(story, text, twin=None):
    """One person counts once for each number, however often they write."""
    seen = set()
    for kind, value, _, _ in extract(text):
        row = Identifier.for_value(kind, value)
        if row.pk in seen or len(seen) >= 6:
            continue
        seen.add(row.pk)
        report, new = IdentifierReport.objects.get_or_create(
            identifier=row, reporter_key=story.reporter_key,
            defaults={"story": story, "scam_type": story.scam_type,
                      "wallet": story.payment_method if story.payment_method in {"bkash", "nagad", "rocket"} else ""})
        if not new:  # a renewal: a moderator looks at it again
            report.story, report.status = story, "pending"
        day = row.reports.filter(created_at__gt=timezone.now() - timedelta(days=1)).count()
        report.suspicious = "; ".join(filter(None, [
            f"{day} reports in 24 hours" if day >= BURST else "",
            f"Same text as {twin.public_id}" if twin else ""]))
        report.save()


@transaction.atomic
def receive(data, images, *, author, sender):
    """Returns (story, tracking token). The token is shown once and only its hash is kept."""
    token = secrets.token_urlsafe(24)
    identifiers = data.pop("identifiers", "")
    title, body = data.pop("title"), data.pop("body")
    same_as = Story.objects.public().filter(public_id=data.pop("same_as", "") or "-").first()
    story = Story.objects.create(
        **data, private_title=title, private_body=body, public_title=redact(title)[:160], public_body=redact(body), language=language_of(body),
        author=author, reporter_key=sender, tracking_hash=tracking_hash(token), same_as=same_as)
    everything = f"{title}\n{body}\n{identifiers}"
    story.review_flags, twin = _story_flags(story, body)
    report_identifiers(story, everything, twin)
    for upload in images:
        row = pictures.add(story, upload)
        if type(row).objects.filter(sha256=row.sha256).exclude(story=story).exists():
            story.review_flags.append("A picture was already used in another report")
    story.save(update_fields=["review_flags"])
    StoryStep.objects.bulk_create(StoryStep(story=story, order=i, **s) for i, s in enumerate(draft_steps(story.public_body)))
    if images:
        from .tasks import analyse_evidence
        transaction.on_commit(lambda: analyse_evidence.delay(story.pk))
    return story, token


# --- deciding ---

class NotReady(Exception):
    pass


def ready_problems(story):
    out = []
    if not story.public_title.strip() or not story.public_body.strip():
        out.append("Write a public title and text.")
    if not story.scam_type_id:
        out.append("Choose a scam type.")
    steps = list(story.steps.all())
    if len(steps) < 2:
        out.append("Add at least two steps to the timeline.")
    if steps and not any(s.could_stop for s in steps):
        out.append("Mark the step where it could have been stopped.")
    if any(s.could_stop and not s.stop_tip.strip() for s in steps):
        out.append("Say what would have stopped it.")
    return out


def _join_cluster(story):
    if not story.same_as_id or story.cluster_id:
        return
    other = story.same_as
    if not other.cluster_id:
        other.cluster = StoryCluster.objects.create()
        other.save(update_fields=["cluster"])
    story.cluster = other.cluster


@transaction.atomic
def publish(story, actor):
    problems = ready_problems(story)
    if problems:
        raise NotReady(problems)
    # The last gate. Whatever a moderator typed, personal details are removed again here.
    story.public_title, story.public_body = redact(story.public_title), redact(story.public_body)
    for step in story.steps.all():
        step.public_text, step.stop_tip = redact(step.public_text), redact(step.stop_tip)
        step.save()
    _join_cluster(story)
    story.status, story.published_at = "published", story.published_at or timezone.now()
    story.save()
    audit(actor, "published", story)


def decide(story, action, note, actor):
    if action == "publish":
        return publish(story, actor)
    story.status = {"review": "in_review", "ask": "needs_info", "reject": "rejected", "unpublish": "in_review"}[action]
    if action in {"ask", "reject"}:
        story.reporter_note = redact(note)
    story.save()
    if action == "reject":
        story.identifier_reports.filter(status="pending").update(status="rejected")
    audit(actor, {"review": "started review", "ask": "asked for more", "reject": "rejected", "unpublish": "unpublished"}[action], story, note)


def decide_report(report, approve, actor):
    report.status = "approved" if approve else "rejected"
    if approve:
        report.expires_at = timezone.now() + REPORT_LIFETIME
    report.save()
    audit(actor, "approved report" if approve else "rejected report", report, report.identifier.masked)


# --- counting people ---

def people_count(story):
    """How many different people met this scam: story writers and "Same happened to me", each counted once."""
    group = Story.objects.public().filter(cluster=story.cluster_id) if story.cluster_id else Story.objects.filter(pk=story.pk)
    keys = set(group.values_list("reporter_key", flat=True))
    keys |= set(Reaction.objects.filter(story__in=group, kind="same").values_list("sender_key", flat=True))
    return len(keys)
