from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView

from checker.api import check_card, pause_card
from core.views import health, media
from engage.posters import poster
from scams.public import case_card, type_card
from stories.api import story_card

urlpatterns = [
    path("healthz", health),
    path("media/<path:path>", media),
    path("control/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("share/check/<str:public_id>.png", check_card),
    path("share/story/<str:public_id>.png", story_card),
    path("share/case/<str:public_id>.png", case_card),
    path("share/type/<slug:slug>.png", type_card),
    path("share/pause.png", pause_card),
    path("share/poster/<slug:place>-<str:lang>.<str:kind>", poster),
    path("api/v1/", include("config.api_urls")),
]
