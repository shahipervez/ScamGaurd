"""'This is wrong' and 'I am the owner'. A credible dispute hides the record while a person reviews it."""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from core.models import audit
from core.privacy import redact
from core.text import extract

from .models import Case, Dispute, Identifier

REVIEW_TIME = timedelta(days=3)
AUTO_HIDE = 3  # this many different people disputing one record hides it before anyone reviews it


def find_target(kind, value):
    """The record behind a dispute form, or None. Never tells the sender whether a number is on record."""
    from collector.models import CollectedItem
    from stories.models import Comment, Story
    if kind == "identifier":
        found = next(iter(extract(value)), None)
        return Identifier.lookup_value(found[0], found[1]) if found else None
    model = {"story": Story, "case": Case, "item": CollectedItem, "comment": Comment}[kind]
    field = "pk" if kind == "comment" else "public_id"
    if field == "pk" and not value.isdigit():
        return None
    return model.objects.filter(**{field: value}).first()


def target_of(dispute):
    from collector.models import CollectedItem
    from stories.models import Comment, Story
    model = {"story": Story, "case": Case, "item": CollectedItem, "comment": Comment, "identifier": Identifier}[dispute.target_type]
    return model.objects.filter(pk=dispute.target_id).first()


def _set_hidden(target, hidden):
    if target and target.hidden != hidden:
        target.hidden = hidden
        target.save(update_fields=["hidden"])


@transaction.atomic
def open_dispute(data, sender):
    target = find_target(data["target_type"], data["target_id"])
    if target is None:
        return None
    fields = {**data, "target_id": str(target.pk)}
    dispute = Dispute.objects.filter(target_type=data["target_type"], target_id=target.pk, sender_key=sender, status__in=["open", "credible"]).first()
    if dispute:  # the same person writing again adds to their request instead of counting twice
        dispute.message = f"{dispute.message}\n\n{data['message']}"
        dispute.contact = data.get("contact") or dispute.contact
        dispute.reply = data.get("reply") or dispute.reply
        dispute.save()
        return dispute
    dispute = Dispute.objects.create(**fields, sender_key=sender, due_at=timezone.now() + REVIEW_TIME)
    same = Dispute.objects.filter(target_type=dispute.target_type, target_id=dispute.target_id, status__in=["open", "credible"])
    if same.values("sender_key").distinct().count() >= AUTO_HIDE:
        same.update(status="credible")
        dispute.status = "credible"
        _set_hidden(target, True)
        audit(None, "hidden after several disputes", target)
    return dispute


@transaction.atomic
def resolve(dispute, action, actor, note="", publish_reply=False):
    """credible: hide now, decide later. uphold: keep it hidden for good. reject: show it again."""
    target = target_of(dispute)
    dispute.status = {"credible": "credible", "uphold": "upheld", "reject": "rejected"}[action]
    dispute.reviewer = actor
    dispute.resolution = note[:500]
    if action != "credible":
        dispute.closed_at = timezone.now()
    dispute.save()
    if publish_reply and dispute.reply and isinstance(target, Identifier):
        target.owner_reply = redact(dispute.reply)
        target.save(update_fields=["owner_reply"])
    if action == "reject":
        still = Dispute.objects.filter(target_type=dispute.target_type, target_id=dispute.target_id, status__in=["credible", "upheld"]).exists()
        _set_hidden(target, still)
    else:
        _set_hidden(target, True)
    audit(actor, f"dispute {dispute.status}", dispute, note)
