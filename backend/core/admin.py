"""Django's admin is the content editor: scam types, contacts, lessons, sources, official figures, homepage.
Moderation, disputes, theme and alerts live in the staff area of the website, which writes the audit log."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from accounts.models import User
from collector.models import Source
from engage.models import Lesson, SimulatorScenario
from scams.models import Case, EmergencyContact, OfficialStat, ScamType

from .models import District, SiteSetting, audit

admin.site.site_header = "ScamGuard content"
admin.site.site_title = "ScamGuard"


class ContentAdmin(admin.ModelAdmin):
    ability = "content"

    def _allowed(self, request, obj=None):
        return request.user.is_authenticated and self.ability in getattr(request.user, "abilities", ())

    has_view_permission = has_change_permission = has_delete_permission = _allowed

    def has_add_permission(self, request):
        return self._allowed(request)

    def has_module_permission(self, request):
        return self._allowed(request)

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        audit(request.user, "edited" if change else "created", obj, ", ".join(form.changed_data))

    def delete_model(self, request, obj):
        audit(request.user, "deleted", obj, str(obj))
        super().delete_model(request, obj)


@admin.register(ScamType)
class ScamTypeAdmin(ContentAdmin):
    list_display = ["name", "name_bn", "order"]


@admin.register(EmergencyContact)
class ContactAdmin(ContentAdmin):
    list_display = ["name", "number", "checked_at", "source_url"]


@admin.register(OfficialStat)
class OfficialStatAdmin(ContentAdmin):
    list_display = ["label", "value", "publisher", "source_date", "published"]


@admin.register(Case)
class CaseAdmin(ContentAdmin):
    list_display = ["title", "scam_type", "legal_status", "published", "hidden"]
    search_fields = ["title"]


@admin.register(Lesson, SimulatorScenario)
class LearnAdmin(ContentAdmin):
    list_display = ["title", "order", "published"]


@admin.register(SiteSetting)
class SiteSettingAdmin(ContentAdmin):
    autocomplete_fields = []
    raw_id_fields = ["featured_story"]

    def has_add_permission(self, request):
        return False


@admin.register(Source)
class SourceAdmin(ContentAdmin):
    ability = "sources"
    list_display = ["name", "kind", "enabled", "trusted", "last_ok_at", "failures"]


@admin.register(User)
class RoleAdmin(UserAdmin):
    list_display = ["username", "role", "is_active", "date_joined"]
    list_filter = ["role"]
    search_fields = ["username"]
    fieldsets = [(None, {"fields": ["username", "password", "email", "role", "is_active", "is_superuser"]})]
    add_fieldsets = [(None, {"fields": ["username", "password1", "password2", "role"]})]
    filter_horizontal = []

    def _allowed(self, request, obj=None):
        return request.user.is_authenticated and "audit" in getattr(request.user, "abilities", ())

    has_view_permission = has_change_permission = has_delete_permission = has_module_permission = _allowed

    def has_add_permission(self, request):
        return self._allowed(request)

    def get_readonly_fields(self, request, obj=None):
        return [] if request.user.is_superuser else ["is_superuser"]


admin.site.register(District, ContentAdmin)
