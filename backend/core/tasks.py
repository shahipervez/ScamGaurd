"""Retention: what we delete, and when. The privacy page repeats these numbers."""
from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from checker.models import CheckResult
from collector.models import SeenUrl, SourceRun
from deals.models import SharedCase
from engage.models import GuardianPair, GuardianQuestion, Subscription
from scams.models import Dispute, IdentifierReport
from stories.models import Comment, Story

DAYS = {"checks": 90, "unpublished_stories": 30, "originals": 90, "contacts": 180, "disputes": 365, "comments": 30, "runs": 60, "seen": 90,
        "family_questions": 30, "unconfirmed": 7}


@shared_task
def apply_retention():
    now = timezone.now()

    def before(key):
        return now - timedelta(days=DAYS[key])

    CheckResult.objects.filter(created_at__lt=before("checks")).delete()
    for story in Story.objects.filter(status__in=["rejected", "withdrawn"], created_at__lt=before("unpublished_stories")):
        story.erase_private()
    for story in Story.objects.filter(status="published", published_at__lt=before("originals")).prefetch_related("evidence"):
        for e in story.evidence.all():
            if e.original:
                e.original.delete(save=False)
                e.save(update_fields=["original"])
    Story.objects.filter(created_at__lt=before("contacts")).exclude(reporter_contact="").update(reporter_contact="")
    Dispute.objects.filter(closed_at__lt=before("disputes")).exclude(contact="").update(contact="")
    Comment.objects.filter(status="rejected", created_at__lt=before("comments")).delete()
    IdentifierReport.objects.filter(expires_at__lt=now - timedelta(days=30)).delete()
    SourceRun.objects.filter(started_at__lt=before("runs")).delete()
    SeenUrl.objects.filter(seen_at__lt=before("seen")).delete()
    GuardianQuestion.objects.filter(created_at__lt=before("family_questions")).delete()
    SharedCase.objects.filter(expires_at__lt=now).delete()
    GuardianPair.objects.filter(accepted_at=None, invited_until__lt=now).delete()
    Subscription.objects.filter(confirmed=False, created_at__lt=before("unconfirmed")).delete()
