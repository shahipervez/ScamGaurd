from django.db import models

from core.crypto import EncryptedTextField


class SharedCase(models.Model):
    """An evidence passport: a covered copy of one comparison, behind a private link that ends."""
    view_hash = models.CharField(max_length=64, unique=True, help_text="Keyed hash of the code in the link.")
    owner_hash = models.CharField(max_length=64, unique=True, help_text="Keyed hash of the owner's own code.")
    data = EncryptedTextField(help_text="JSON. Numbers, names and addresses are covered before it is saved.")
    log = models.JSONField(default=list, help_text='[["2026-12-31T10:00:00+06:00", "opened"]]. No addresses, no devices.')
    expires_at = models.DateTimeField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)


class CaseNote(models.Model):
    """What a trusted person thinks about one finding, or about the whole deal."""
    case = models.ForeignKey(SharedCase, on_delete=models.CASCADE, related_name="notes")
    about = models.CharField(max_length=40, blank=True, help_text="A finding's code. Empty: the whole deal.")
    mark = models.CharField(max_length=8, choices=[("stop", "Do not pay"), ("ask", "Ask first"), ("fine", "Looks fine to me")])
    name = EncryptedTextField(blank=True)
    text = EncryptedTextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
