"""Slows down password guessing on every sign-in form, the staff one at /control/ included."""
from django.core.cache import cache
from django.core.exceptions import PermissionDenied

from core.api import client_ip
from core.crypto import keyed_hash

PER_ADDRESS = 15, 15 * 60
# High, so that a stranger cannot easily lock somebody else out by guessing on purpose.
PER_NAME = 60, 60 * 60


def _limits(request, username):
    if request is not None:
        yield "signin:ip:" + keyed_hash("signin", client_ip(request)), PER_ADDRESS
    if username:
        yield "signin:name:" + keyed_hash("signin", username.strip().lower()), PER_NAME


def blocked(request, username):
    return any(cache.get(key, 0) >= most for key, (most, _) in _limits(request, username))


def failed(sender, credentials, request=None, **kwargs):
    for key, (_, seconds) in _limits(request, credentials.get("username")):
        if not cache.add(key, 1, seconds):
            try:
                cache.incr(key)
            except ValueError:  # ran out between the two calls
                cache.set(key, 1, seconds)


class SlowDown:
    """First in AUTHENTICATION_BACKENDS. Refusing here stops Django before it looks at the password."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        if blocked(request, username):
            raise PermissionDenied
        return None
