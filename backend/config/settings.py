"""All settings come from environment variables. See .env.example."""
import base64
import hashlib
import os
from pathlib import Path

import dj_database_url
from celery.schedules import crontab
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def env(name, default=""):
    return os.environ.get(name, default).strip()


def env_bool(name, default=False):
    return env(name, str(default)).lower() in {"1", "true", "yes", "on"}


def env_list(name, default=""):
    return [v.strip() for v in env(name, default).split(",") if v.strip()]


def _load_dotenv():
    path = BASE_DIR.parent / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.partition("=")
            if sep and not key.strip().startswith("#"):
                os.environ.setdefault(key.strip(), value.strip().strip('"'))


_load_dotenv()

DEBUG = env_bool("DEBUG", False)


def secret(name):
    """Real secrets are mandatory in production. In development a fixed, clearly unsafe one is derived."""
    value = env(name)
    if value:
        return value
    if not DEBUG:
        raise ImproperlyConfigured(f"{name} must be set when DEBUG is off.")
    return base64.urlsafe_b64encode(hashlib.sha256(f"dev-only-{name}".encode()).digest()).decode()


SECRET_KEY = secret("SECRET_KEY")
# Comma-separated Fernet keys. The first encrypts, all of them decrypt, so keys can be rotated.
FIELD_ENCRYPTION_KEYS = secret("FIELD_ENCRYPTION_KEYS").split(",")
LOOKUP_HMAC_KEY = secret("LOOKUP_HMAC_KEY")

ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1,backend")
PUBLIC_URL = env("PUBLIC_URL", "http://localhost:3000").rstrip("/")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", PUBLIC_URL)
# How many proxies in front of Django add to X-Forwarded-For. 1 = our Node server.
TRUSTED_PROXY_COUNT = int(env("TRUSTED_PROXY_COUNT", "1"))

INSTALLED_APPS = [
    "django.contrib.admin", "django.contrib.auth", "django.contrib.contenttypes", "django.contrib.sessions",
    "django.contrib.messages", "django.contrib.staticfiles", "django.contrib.postgres",
    "rest_framework", "rest_framework.authtoken", "drf_spectacular", "corsheaders",
    "core", "accounts", "scams", "checker", "stories", "collector", "engage", "desk", "deals", "aether",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "core.middleware.SecurityHeadersMiddleware",
]
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates", "DIRS": [], "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request", "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]

DATABASES = {"default": dj_database_url.parse(
    env("DATABASE_URL", "postgres://scamguard:devpass@127.0.0.1:5432/scamguard"), conn_max_age=60)}

# For hosts without Redis or a lasting disk (Vercel): rate limits, caches and uploaded files live in PostgreSQL.
KEEP_IN_DATABASE = env_bool("KEEP_IN_DATABASE")
if KEEP_IN_DATABASE:  # such hosts put a connection pooler in front, which cannot hold cursors open
    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True

REDIS_URL = env("REDIS_URL")
if REDIS_URL:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}}
elif KEEP_IN_DATABASE:  # `manage.py createcachetable` makes the table
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.db.DatabaseCache", "LOCATION": "cache"}}
else:
    # Fine for one developer. Production needs Redis so rate limits are shared between processes.
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

CELERY_BROKER_URL = REDIS_URL or "memory://"
CELERY_TASK_ALWAYS_EAGER = not REDIS_URL
CELERY_TASK_IGNORE_RESULT = True
CELERY_TASK_TIME_LIMIT = 600
CELERY_TIMEZONE = "Asia/Dhaka"
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BEAT_SCHEDULE = {
    "collect-hourly": {"task": "collector.tasks.collect_due", "schedule": crontab(minute=7)},
    "refresh-youtube-daily": {"task": "collector.tasks.refresh_youtube", "schedule": crontab(hour=4, minute=20)},
    "retention-daily": {"task": "core.tasks.apply_retention", "schedule": crontab(hour=3, minute=40)},
    "trend-drafts-weekly": {"task": "scams.tasks.draft_trend_summaries",
                            "schedule": crontab(hour=6, minute=0, day_of_week="sat")},
    "email-digest-weekly": {"task": "engage.tasks.send_digests",
                            "schedule": crontab(hour=9, minute=0, day_of_week="sun")},
}

AUTH_USER_MODEL = "accounts.User"
AUTHENTICATION_BACKENDS = ["accounts.guard.SlowDown", "django.contrib.auth.backends.ModelBackend"]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
        "rest_framework.authentication.TokenAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_PAGINATION_CLASS": "core.api.Pages",
    "PAGE_SIZE": 12,
    "DEFAULT_THROTTLE_CLASSES": ["core.api.ClientThrottle"],
    "DEFAULT_THROTTLE_RATES": {
        "default": "240/min", "check": "30/min", "submit": "6/hour", "react": "60/min",
        "comment": "10/hour", "dispute": "10/hour", "auth": "20/hour", "pack": "10/hour",
        "subscribe": "10/hour", "family": "30/hour", "deal": "40/min", "voice": "12/hour", "share": "20/hour", "case": "120/hour",
    },
}
SPECTACULAR_SETTINGS = {
    "TITLE": "ScamGuard API", "VERSION": "1.0.0", "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True, "ENUM_GENERATE_CHOICE_DESCRIPTION": False,
}

LANGUAGE_CODE = "en"
TIME_ZONE = "Asia/Dhaka"
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(env("MEDIA_ROOT") or BASE_DIR / "media")
PRIVATE_MEDIA_ROOT = Path(env("PRIVATE_MEDIA_ROOT") or BASE_DIR / "private_media")
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "private": {"BACKEND": "django.core.files.storage.FileSystemStorage",
                "OPTIONS": {"location": str(PRIVATE_MEDIA_ROOT), "base_url": None}},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}
if KEEP_IN_DATABASE:
    STORAGES["default"] = {"BACKEND": "core.files.DatabaseStorage"}
    STORAGES["private"] = {"BACKEND": "core.files.DatabaseStorage", "OPTIONS": {"space": "private"}}
UPLOAD_MAX_MB = 8
UPLOAD_MAX_FILES = 6
DATA_UPLOAD_MAX_MEMORY_SIZE = 2 * 1024 * 1024
EVIDENCE_LINK_SECONDS = 300

# Cookies and transport
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = PUBLIC_URL.startswith("https://")
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_HSTS_SECONDS = 31536000 if SESSION_COOKIE_SECURE else 0
X_FRAME_OPTIONS = "DENY"
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS")

EMAIL_HOST = env("EMAIL_HOST")
EMAIL_PORT = int(env("EMAIL_PORT", "587"))
EMAIL_HOST_USER = env("EMAIL_HOST_USER")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD")
EMAIL_USE_TLS = True
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "ScamGuard <no-reply@localhost>")

# Adapters. Empty means "Not connected".
YOUTUBE_API_KEY = env("YOUTUBE_API_KEY")
SAFE_BROWSING_API_KEY = env("SAFE_BROWSING_API_KEY")
ANTHROPIC_API_KEY = env("ANTHROPIC_API_KEY")
LLM_MODEL = env("LLM_MODEL", "claude-haiku-5-5")
META_ACCESS_TOKEN = env("META_ACCESS_TOKEN")
META_PAGE_CONTENT_APPROVED = env_bool("META_PAGE_CONTENT_APPROVED")
TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN")
TELEGRAM_CHANNEL_ID = env("TELEGRAM_CHANNEL_ID")
VAPID_PRIVATE_KEY = env("VAPID_PRIVATE_KEY")
VAPID_PUBLIC_KEY = env("VAPID_PUBLIC_KEY")
VAPID_CONTACT = env("VAPID_CONTACT")
CLAMAV_HOST = env("CLAMAV_HOST")
CLAMAV_PORT = int(env("CLAMAV_PORT", "3310"))
TESSERACT_CMD = env("TESSERACT_CMD", "tesseract")
TESSDATA_DIR = env("TESSDATA_DIR")
# Voice notes are read on this server. The name of a faster-whisper model, such as "small". Empty means "Not connected".
VOICE_MODEL = env("VOICE_MODEL")
CRAWLER_USER_AGENT = env("CRAWLER_USER_AGENT", f"ScamGuardBot/1.0 (+{PUBLIC_URL}/pages/about)")
LINK_CHECKS_ONLINE = env_bool("LINK_CHECKS_ONLINE", True)

LOGGING = {
    "version": 1, "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
