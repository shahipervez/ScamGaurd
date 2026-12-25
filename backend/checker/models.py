from django.db import models

from core.models import public_id


class CheckResult(models.Model):
    """What was found, never what was pasted. The message itself is not stored."""
    public_id = models.CharField(max_length=12, unique=True, default=public_id, editable=False)
    source = models.CharField(max_length=12, default="text", choices=[("text", "Text"), ("image", "Screenshot")])
    level = models.CharField(max_length=8, choices=[("high", "High risk"), ("careful", "Be careful"),
                                                    ("none", "No warning found")])
    language = models.CharField(max_length=8, blank=True)
    reasons = models.JSONField(default=list, help_text="Rule codes only.")
    scam_type = models.ForeignKey("scams.ScamType", null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
