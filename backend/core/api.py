"""Pieces every API view shares."""
from django.conf import settings
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import BasePermission
from rest_framework.throttling import ScopedRateThrottle

from .crypto import keyed_hash


def client_ip(request):
    """The address our own proxy saw. Anything further left in the header can be typed in by the visitor."""
    hops = [h.strip() for h in request.META.get("HTTP_X_FORWARDED_FOR", "").split(",") if h.strip()]
    n = settings.TRUSTED_PROXY_COUNT
    if n and len(hops) >= n:
        return hops[-n]
    return request.META.get("REMOTE_ADDR", "")


def sender_key(request):
    """Tells reporters apart without recording who they are. IPs are hashed with a secret key."""
    if request.user.is_authenticated:
        return keyed_hash("sender", f"user:{request.user.pk}")
    return keyed_hash("sender", f"ip:{client_ip(request)}")


class Pages(PageNumberPagination):
    page_size_query_param = "page_size"
    max_page_size = 50


class ClientThrottle(ScopedRateThrottle):
    """Uses `throttle_scope` on the view. Scoped limits apply to writes; reads get the default limit."""

    def allow_request(self, request, view):
        scope = getattr(view, "throttle_scope", None)
        self.scope = scope if scope and request.method not in ("GET", "HEAD", "OPTIONS") else "default"
        self.rate = self.get_rate()
        self.num_requests, self.duration = self.parse_rate(self.rate)
        return super(ScopedRateThrottle, self).allow_request(request, view)

    def get_cache_key(self, request, view):
        return f"throttle:{self.scope}:{sender_key(request)}"


class Can(BasePermission):
    """`Can("moderate")` in permission_classes."""

    def __init__(self, ability=None):
        self.ability = ability

    def __call__(self):
        return self

    def has_permission(self, request, view):
        return request.user.is_authenticated and self.ability in request.user.abilities
