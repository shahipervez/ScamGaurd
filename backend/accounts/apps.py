from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "accounts"

    def ready(self):
        from django.contrib.auth.signals import user_login_failed

        from .guard import failed
        user_login_failed.connect(failed, dispatch_uid="slow-down")
