from django.conf import settings
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector
from django.core.files.storage import storages
from django.db import models

from core.crypto import EncryptedTextField
from core.models import public_id


def private_storage():
    return storages["private"]


class PublicStories(models.QuerySet):
    def public(self):
        return self.filter(status="published", hidden=False)


class StoryCluster(models.Model):
    """Stories about the same scam."""
    public_id = models.CharField(max_length=12, unique=True, default=public_id, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)


CONTACT_WAYS = ["phone", "sms", "facebook", "messenger", "whatsapp", "telegram", "website", "in_person", "other"]
PAYMENT_METHODS = ["bkash", "nagad", "rocket", "bank", "card", "cash", "crypto", "other", "none"]
AGE_GROUPS = ["under_18", "18_29", "30_44", "45_59", "60_plus"]


def _choices(values):
    return [(v, v.replace("_", " ").capitalize()) for v in values]


class Story(models.Model):
    """`private_*` and `reporter_*` never leave the staff area. Public pages read `public_*` only."""
    public_id = models.CharField(max_length=12, unique=True, default=public_id, editable=False)
    status = models.CharField(max_length=10, default="received", db_index=True, choices=[
        ("received", "Received"), ("in_review", "In review"), ("needs_info", "Needs more information"),
        ("published", "Published"), ("rejected", "Not published"), ("withdrawn", "Withdrawn")])
    hidden = models.BooleanField(default=False, help_text="Hidden while a dispute is reviewed.")
    private_title = EncryptedTextField()
    private_body = EncryptedTextField()
    public_title = models.CharField(max_length=160, blank=True)
    public_body = models.TextField(blank=True)
    language = models.CharField(max_length=8, blank=True)
    scam_type = models.ForeignKey("scams.ScamType", null=True, blank=True, on_delete=models.SET_NULL,
                                  related_name="stories")
    contact_way = models.CharField(max_length=12, choices=_choices(CONTACT_WAYS), blank=True)
    payment_method = models.CharField(max_length=12, choices=_choices(PAYMENT_METHODS), blank=True)
    amount_lost = models.PositiveIntegerField(null=True, blank=True)
    district = models.ForeignKey("core.District", null=True, blank=True, on_delete=models.SET_NULL)
    incident_date = models.DateField(null=True, blank=True)
    age_group = models.CharField(max_length=10, choices=_choices(AGE_GROUPS), blank=True)
    video_url = models.URLField(max_length=400, blank=True)
    display_name = models.CharField(max_length=40, blank=True, help_text="Empty = anonymous.")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                               related_name="stories")
    reporter_contact = EncryptedTextField(blank=True)
    reporter_key = models.CharField(max_length=64)
    tracking_hash = models.CharField(max_length=64, unique=True)
    reporter_note = models.TextField(blank=True, help_text="Message from the moderator, shown on the private link.")
    reporter_answer = EncryptedTextField(blank=True)
    review_flags = models.JSONField(default=list)
    same_as = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cluster = models.ForeignKey(StoryCluster, null=True, blank=True, on_delete=models.SET_NULL,
                                related_name="stories")
    is_sample = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)

    objects = PublicStories.as_manager()

    class Meta:
        ordering = ["-published_at", "-created_at"]
        indexes = [GinIndex(fields=["public_title"], name="story_title_trgm", opclasses=["gin_trgm_ops"]),
                   GinIndex(SearchVector("public_title", "public_body", config="simple"), name="story_words")]

    def __str__(self):
        return self.public_id

    def erase_private(self):
        """Remove everything that points to the reporter. The approved public copy may stay."""
        for item in self.evidence.all():
            if item.original:
                item.original.delete(save=False)
                item.save(update_fields=["original"])
        self.private_title = self.private_body = "[erased]"
        self.reporter_contact = self.reporter_answer = self.display_name = ""
        self.author = None
        if self.status != "published":
            self.status = "withdrawn"
            self.public_title = self.public_body = ""
        self.save()


TRICKS = {
    "trust": "Borrowed trust", "urgency": "Rushed you", "secrecy": "Asked for secrecy", "fear": "Used fear",
    "greed": "Promised easy money", "small_yes": "Started small", "authority": "Pretended to be official",
    "isolation": "Kept you from checking", "sunk_cost": "One more payment", "code": "Asked for a code",
    "none": "No trick at this step",
}


class StoryStep(models.Model):
    """One step of a scam autopsy, written or edited by a moderator."""
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="steps")
    order = models.PositiveSmallIntegerField()
    public_text = models.CharField(max_length=400)
    trick = models.CharField(max_length=12, choices=list(TRICKS.items()), default="none")
    could_stop = models.BooleanField(default=False)
    stop_tip = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["order"]


class Evidence(models.Model):
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="evidence")
    original = models.FileField(upload_to="evidence/%Y/%m", storage=private_storage,
                                help_text="Encrypted. Location data already removed.")
    public_image = models.ImageField(upload_to="evidence/%Y/%m", blank=True)
    boxes = models.JSONField(default=list, help_text="[x, y, w, h, reason] in pixels, painted over in the public copy.")
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64, db_index=True)
    scan = models.CharField(max_length=10, default="skipped")
    text_checked = models.BooleanField(default=False, help_text="OCR ran, so numbers were looked for.")
    approved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class Comment(models.Model):
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    display_name = models.CharField(max_length=40, blank=True)
    private_body = EncryptedTextField()
    public_body = models.TextField(blank=True)
    review_flags = models.JSONField(default=list)
    sender_key = models.CharField(max_length=64)
    status = models.CharField(max_length=10, default="pending", db_index=True,
                              choices=[(s, s.title()) for s in ("pending", "approved", "rejected")])
    hidden = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


REACTIONS = {"same": "Same happened to me", "helped": "This helped me", "strong": "Stay strong"}


class Reaction(models.Model):
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="reactions")
    kind = models.CharField(max_length=8, choices=list(REACTIONS.items()))
    sender_key = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["story", "kind", "sender_key"], name="one_reaction_each")]
