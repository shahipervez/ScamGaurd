from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.TextChoices):
    MEMBER = "member", "Member"
    ANALYST = "analyst", "Analyst"
    EDITOR = "editor", "Editor"
    MODERATOR = "moderator", "Moderator"
    ADMIN = "admin", "Admin"


# What each role may do in the staff area.
ABILITIES = {
    Role.MEMBER: set(),
    Role.ANALYST: {"stats"},
    Role.EDITOR: {"stats", "content"},
    Role.MODERATOR: {"stats", "moderate"},
    Role.ADMIN: {"stats", "content", "moderate", "sources", "theme", "alerts", "trends", "audit"},
}


class User(AbstractUser):
    """Email is optional: someone hiding a scam from an abuser may not want one on file."""
    role = models.CharField(max_length=12, choices=Role.choices, default=Role.MEMBER)
    first_name = last_name = None

    REQUIRED_FIELDS = []

    @property
    def abilities(self):
        return ABILITIES[Role.ADMIN] if self.is_superuser else ABILITIES.get(self.role, set())

    def save(self, *args, **kwargs):
        # Only admins and editors use Django's own admin.
        self.is_staff = self.is_superuser or self.role in {Role.ADMIN, Role.EDITOR}
        super().save(*args, **kwargs)
