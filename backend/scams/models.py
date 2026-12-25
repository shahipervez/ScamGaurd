from datetime import timedelta

from django.conf import settings
from django.contrib.postgres.indexes import GinIndex
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Count, Q
from django.utils import timezone

from core.crypto import EncryptedTextField, keyed_hash
from core.models import public_id
from core.privacy import defang, mask_phone

REPORT_LIFETIME = timedelta(days=365)
MIN_INDEPENDENT_REPORTS = 2


class ScamType(models.Model):
    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    name_bn = models.CharField(max_length=80, blank=True)
    where = models.CharField(max_length=8, default="online", help_text="The part of the library it belongs to.", choices=[
        ("phone", "On your phone"), ("online", "On social media and websites"), ("money", "Work, travel and investment"), ("street", "Face to face")])
    summary = models.CharField(max_length=300)
    how_it_starts = models.TextField()
    phrases = models.JSONField(default=list, help_text='[{"text": "...", "meaning": "..."}]')
    warning_signs = models.JSONField(default=list)
    how_to_stop = models.JSONField(default=list)
    after_paying = models.JSONField(default=list)
    keywords = models.JSONField(default=list, help_text="Lower-case words used to classify news.")
    sensitive = models.BooleanField(default=False, help_text="Shows the quick-exit button, e.g. blackmail.")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class LegalStatus(models.TextChoices):
    NONE = "none", "No person involved"
    ALLEGED = "alleged", "Alleged"
    ARRESTED = "arrested", "Arrested"
    CHARGED = "charged", "Charged"
    CONVICTED = "convicted", "Convicted"


class Case(models.Model):
    """One event, with every news item about it."""
    public_id = models.CharField(max_length=12, unique=True, default=public_id, editable=False)
    title = models.CharField(max_length=300)
    summary = models.TextField(blank=True)
    scam_type = models.ForeignKey(ScamType, null=True, blank=True, on_delete=models.SET_NULL, related_name="cases")
    district = models.ForeignKey("core.District", null=True, blank=True, on_delete=models.SET_NULL)
    event_date = models.DateField(null=True, blank=True, db_index=True)
    names_person = models.BooleanField(default=False, help_text="The title or summary names someone.")
    legal_status = models.CharField(max_length=10, choices=LegalStatus.choices, default=LegalStatus.NONE)
    status_source_url = models.URLField(max_length=600, blank=True)
    status_checked_at = models.DateField(null=True, blank=True)
    published = models.BooleanField(default=False, db_index=True)
    hidden = models.BooleanField(default=False, help_text="Hidden while a dispute is reviewed.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-event_date", "-id"]
        indexes = [GinIndex(fields=["title"], name="case_title_trgm", opclasses=["gin_trgm_ops"])]
        constraints = [models.CheckConstraint(
            name="named_case_needs_status_and_source",
            condition=Q(names_person=False) | (~Q(legal_status="none") & ~Q(status_source_url="")))]

    def __str__(self):
        return self.title

    def clean(self):
        if self.names_person and (self.legal_status == LegalStatus.NONE or not self.status_source_url):
            raise ValidationError("A case that names someone needs a legal status and a source link.")


class IdentifierKind(models.TextChoices):
    PHONE = "phone", "Phone or wallet number"
    LINK = "link", "Website"
    FACEBOOK = "facebook", "Facebook page"


class Identifier(models.Model):
    kind = models.CharField(max_length=10, choices=IdentifierKind.choices)
    lookup = models.CharField(max_length=64, help_text="Keyed hash of the normalised value.")
    value = EncryptedTextField()
    hidden = models.BooleanField(default=False, help_text="Hidden while a dispute is reviewed, or for good.")
    owner_reply = models.TextField(blank=True, help_text="Approved reply from the owner of this number or page.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["kind", "lookup"], name="one_row_per_identifier")]

    def __str__(self):
        return self.masked

    @staticmethod
    def key(kind, value):
        if kind == IdentifierKind.LINK:
            value = defang(value)  # a report about one page counts for the whole site
        return keyed_hash(f"identifier:{kind}", value)

    @classmethod
    def lookup_value(cls, kind, value):
        return cls.objects.filter(kind=kind, lookup=cls.key(kind, value)).first()

    @classmethod
    def for_value(cls, kind, value):
        return cls.objects.get_or_create(kind=kind, lookup=cls.key(kind, value), defaults={"value": value})[0]

    @property
    def masked(self):
        if self.kind == IdentifierKind.PHONE:
            return mask_phone(self.value)
        return defang(self.value) if self.kind == IdentifierKind.LINK else self.value

    def live_reports(self):
        return self.reports.filter(status="approved", expires_at__gt=timezone.now())

    def public_count(self):
        """How many independent people reported it, or 0 if the publication rules are not met."""
        if self.hidden:
            return 0
        n = self.live_reports().aggregate(n=Count("reporter_key", distinct=True))["n"]
        return n if n >= MIN_INDEPENDENT_REPORTS else 0


def report_expiry():
    return timezone.now() + REPORT_LIFETIME


class IdentifierReport(models.Model):
    identifier = models.ForeignKey(Identifier, on_delete=models.CASCADE, related_name="reports")
    story = models.ForeignKey("stories.Story", null=True, blank=True, on_delete=models.CASCADE,
                              related_name="identifier_reports")
    scam_type = models.ForeignKey(ScamType, null=True, blank=True, on_delete=models.SET_NULL)
    wallet = models.CharField(max_length=20, blank=True)
    reporter_key = models.CharField(max_length=64, help_text="Keyed hash: tells people apart, not who they are.")
    status = models.CharField(max_length=10, default="pending", db_index=True,
                              choices=[(s, s.title()) for s in ("pending", "approved", "rejected")])
    suspicious = models.CharField(max_length=200, blank=True, help_text="Why this may be a coordinated report.")
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=report_expiry)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["identifier", "reporter_key"], name="one_report_per_person")]


DISPUTE_TARGETS = ("story", "identifier", "case", "item", "comment")


class Dispute(models.Model):
    """'This is wrong', 'I am the owner', takedowns, appeals and abuse reports share one queue."""
    target_type = models.CharField(max_length=12, choices=[(t, t.title()) for t in DISPUTE_TARGETS])
    target_id = models.CharField(max_length=40)
    kind = models.CharField(max_length=10, choices=[
        ("wrong", "This is wrong"), ("owner", "I am the owner"), ("takedown", "Takedown request"),
        ("appeal", "Appeal"), ("abuse", "Report abuse")])
    message = EncryptedTextField()
    contact = EncryptedTextField(blank=True)
    reply = models.TextField(blank=True, help_text="Reply the owner wants shown. Public only after approval.")
    sender_key = models.CharField(max_length=64)
    status = models.CharField(max_length=10, default="open", db_index=True, choices=[
        ("open", "Open"), ("credible", "Hidden during review"), ("upheld", "Upheld"), ("rejected", "Rejected")])
    due_at = models.DateTimeField()
    resolution = models.CharField(max_length=500, blank=True)
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["due_at"]
        indexes = [models.Index(fields=["target_type", "target_id"])]


class OfficialStat(models.Model):
    label = models.CharField(max_length=200)
    value = models.CharField(max_length=60)
    period = models.CharField(max_length=80)
    publisher = models.CharField(max_length=120)
    source_url = models.URLField(max_length=600)
    source_date = models.DateField()
    published = models.BooleanField(default=False)

    class Meta:
        ordering = ["-source_date"]

    def __str__(self):
        return f"{self.label}: {self.value}"


class EmergencyContact(models.Model):
    name = models.CharField(max_length=100)
    name_bn = models.CharField(max_length=100, blank=True)
    number = models.CharField(max_length=20)
    group = models.CharField(max_length=10, default="provider", help_text="The emergency step it is shown in.", choices=[
        ("danger", "In danger now"), ("provider", "Bank or wallet company"),
        ("police", "Police"), ("women", "Police, for women"), ("regulator", "If they do not help")])
    purpose = models.CharField(max_length=200)
    purpose_bn = models.CharField(max_length=200, blank=True)
    payment_method = models.CharField(max_length=20, blank=True, help_text="bkash, nagad, rocket, bank, card...")
    source_url = models.URLField(max_length=400, blank=True)
    checked_at = models.DateField(null=True, blank=True, help_text="Empty = not yet confirmed on an official page.")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return f"{self.name} {self.number}"


class TrendSummary(models.Model):
    """Weekly 'how this scam is changing' note. Built only from linked cases, public only once approved."""
    scam_type = models.ForeignKey(ScamType, on_delete=models.CASCADE, related_name="trends")
    week = models.DateField()
    text = models.TextField()
    cases = models.ManyToManyField(Case)
    approved = models.BooleanField(default=False)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-week"]
        constraints = [models.UniqueConstraint(fields=["scam_type", "week"], name="one_summary_per_week")]
