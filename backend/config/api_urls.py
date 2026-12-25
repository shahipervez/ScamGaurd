from django.urls import path

from accounts import api as accounts
from checker import api as checker
from core import views as core

urlpatterns = [
    path("site/", core.SiteView.as_view()),
    path("districts/", core.DistrictsView.as_view()),
    path("auth/session/", accounts.SessionView.as_view()),
    path("auth/register/", accounts.RegisterView.as_view()),
    path("auth/login/", accounts.LoginView.as_view()),
    path("auth/logout/", accounts.LogoutView.as_view()),
    path("auth/token/", accounts.TokenView.as_view()),
    path("auth/account/", accounts.AccountView.as_view()),
    path("check/", checker.CheckView.as_view()),
    path("check/<str:public_id>/", checker.SharedCheckView.as_view()),
]
