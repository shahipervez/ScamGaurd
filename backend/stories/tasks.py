import logging

from celery import shared_task

from . import evidence
from .models import Evidence

log = logging.getLogger(__name__)


@shared_task
def analyse_evidence(story_id):
    for row in Evidence.objects.filter(story_id=story_id):
        try:
            evidence.analyse(row)
        except Exception:  # one bad picture must not stop the rest; it stays private either way
            log.exception("Could not analyse evidence %s", row.pk)
