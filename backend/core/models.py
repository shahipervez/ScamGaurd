import secrets

from django.conf import settings
from django.db import models


def public_id():
    """Short, unguessable, readable in a link. No vowels, so it cannot spell anything."""
    return "".join(secrets.choice("23456789bcdfghjkmnpqrstvwxz") for _ in range(10))


class District(models.Model):
    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=40)
    name_bn = models.CharField(max_length=40)
    division = models.CharField(max_length=20)
    lat = models.FloatField()
    lon = models.FloatField()

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class StoredFile(models.Model):
    """One uploaded file, when files live in the database. See core/files.py."""
    space = models.CharField(max_length=10)
    name = models.CharField(max_length=200)
    data = models.BinaryField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["space", "name"], name="one_file_per_name")]


class ThemeSetting(models.Model):
    """The newest active row wins. Older rows stay, so a colour change can be undone."""
    tokens = models.JSONField(default=dict)
    active = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SiteSetting(models.Model):
    """Editable homepage text and choices. One row."""
    notice = models.CharField(max_length=240, blank=True, help_text="A short line across the top of every page.")
    featured_story = models.ForeignKey("stories.Story", null=True, blank=True, on_delete=models.SET_NULL)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]

    def __str__(self):
        return "Site settings"


class ModerationAction(models.Model):
    """Append-only audit log."""
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=60)
    target_type = models.CharField(max_length=40)
    target_id = models.CharField(max_length=40)
    note = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValueError("The audit log cannot be edited.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("The audit log cannot be deleted.")


def audit(actor, action, target, note=""):
    return ModerationAction.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None, action=action,
        target_type=target._meta.model_name, target_id=str(target.pk), note=note[:500])
