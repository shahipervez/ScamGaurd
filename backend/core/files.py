"""Uploaded files kept in PostgreSQL, for hosts where the disk is wiped between visits (Vercel)."""
from django.core.files.base import ContentFile
from django.core.files.storage import Storage


class DatabaseStorage(Storage):
    """`space` keeps private originals and public copies apart: neither can open the other's files."""

    def __init__(self, space="public"):
        self.space = space

    @property
    def _rows(self):
        from .models import StoredFile
        return StoredFile.objects.filter(space=self.space)

    def _open(self, name, mode="rb"):
        data = self._rows.filter(name=name).values_list("data", flat=True).first()
        if data is None:
            raise FileNotFoundError(name)
        return ContentFile(bytes(data), name=name)

    def _save(self, name, content):
        self._rows.create(space=self.space, name=name, data=content.read())
        return name

    def delete(self, name):
        self._rows.filter(name=name).delete()

    def exists(self, name):
        return self._rows.filter(name=name).exists()

    def url(self, name):
        if self.space != "public":
            raise ValueError("This file is private and has no address.")
        from django.conf import settings
        return settings.MEDIA_URL + name
