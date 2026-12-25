from django.conf import settings
from django.db import models

from core.crypto import EncryptedTextField
from core.models import public_id


class Lesson(models.Model):
    slug = models.SlugField(unique=True)
    title = models.CharField(max_length=120)
    minutes = models.PositiveSmallIntegerField(default=2)
    intro = models.CharField(max_length=300)
    body = models.JSONField(default=list, help_text='["paragraph", ...]')
    quiz = models.JSONField(default=list, help_text='[{"q": "", "options": [""], "answer": 0, "why": ""}]')
    published = models.BooleanField(default=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.title


class SimulatorScenario(models.Model):
    slug = models.SlugField(unique=True)
    title = models.CharField(max_length=120)
    intro = models.CharField(max_length=300)
    channel = models.CharField(max_length=20, default="messenger")
    contact_name = models.CharField(max_length=60, help_text="Fictional.")
    scam_type = models.ForeignKey("scams.ScamType", null=True, blank=True, on_delete=models.SET_NULL)
    nodes = models.JSONField(help_text='{"start": {"says": [""], "trick": "", "why": "", "replies": [{"text": "", "to": ""}]}, '
                                       '"x": {"end": "safe or lost", "says": "", "lesson": ""}}')
    published = models.BooleanField(default=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return self.title


class Alert(models.Model):
    public_id = models.CharField(max_length=12, unique=True, default=public_id, editable=False)
    title = models.CharField(max_length=120)
    body = models.CharField(max_length=400)
    urgent = models.BooleanField(default=False)
    scam_type = models.ForeignKey("scams.ScamType", null=True, blank=True, on_delete=models.SET_NULL)
    district = models.ForeignKey("core.District", null=True, blank=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=8, default="draft", choices=[("draft", "Draft"), ("sent", "Sent")])
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    delivery = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-sent_at", "-created_at"]


class Subscription(models.Model):
    """No type, district or word chosen means every alert."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="devices")
    alerts = models.BooleanField(default=True, help_text="Off: only questions from family.")
    channel = models.CharField(max_length=6, choices=[("email", "Email"), ("web", "Web push"), ("app", "App push")])
    address = EncryptedTextField(help_text="Email, push subscription JSON or Expo token.")
    address_key = models.CharField(max_length=64)
    scam_types = models.ManyToManyField("scams.ScamType", blank=True)
    districts = models.ManyToManyField("core.District", blank=True)
    keywords = models.JSONField(default=list)
    token_hash = models.CharField(max_length=64, unique=True, help_text="For confirm and unsubscribe links.")
    confirmed = models.BooleanField(default=False)
    digest_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["channel", "address_key"], name="one_subscription_per_address")]


class GuardianPair(models.Model):
    """Active only after both people agree: one creates the invite, the other accepts it."""
    asker = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="guardians")
    guardian = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                                 related_name="wards")
    code_hash = models.CharField(max_length=64, unique=True)
    invited_until = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class GuardianQuestion(models.Model):
    pair = models.ForeignKey(GuardianPair, on_delete=models.CASCADE, related_name="questions")
    text = EncryptedTextField()
    level = models.CharField(max_length=8, blank=True)
    answer = models.CharField(max_length=10, blank=True, choices=[
        ("fake", "Do not pay"), ("genuine", "I know this is genuine"), ("call", "Call me first")])
    note = EncryptedTextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
