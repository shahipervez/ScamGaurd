from django.urls import path

from accounts import api as accounts
from checker import api as checker
from collector import api as collector
from core import views as core
from desk import api as desk
from desk import look
from engage import alerts, family, learn
from scams import api as scams
from scams import emergency
from scams import public as pages
from stories import api as stories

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
    path("scam-types/", scams.ScamTypesView.as_view()),
    path("emergency/", emergency.EmergencyView.as_view()),
    path("emergency/draft/", emergency.DraftView.as_view()),
    path("emergency/pack/", emergency.PackView.as_view()),
    path("home/", pages.HomeView.as_view()),
    path("library/<slug:slug>/", pages.LibraryView.as_view()),
    path("cases/", pages.CasesView.as_view()),
    path("cases/<str:public_id>/", pages.CaseView.as_view()),
    path("numbers/", pages.NumbersView.as_view()),
    path("search/", pages.SearchView.as_view()),
    path("sitemap/", pages.SiteMapView.as_view()),
    path("latest/", collector.LatestView.as_view()),
    path("latest/links/", collector.PasteLinkView.as_view()),
    path("latest/<str:public_id>/embed/", collector.embed),
    path("disputes/", scams.DisputesView.as_view()),
    path("stories/", stories.StoriesView.as_view()),
    path("stories/track/", stories.TrackView.as_view()),
    path("stories/<str:public_id>/", stories.StoryView.as_view()),
    path("stories/<str:public_id>/react/", stories.ReactView.as_view()),
    path("stories/<str:public_id>/comments/", stories.CommentsView.as_view()),
    path("learn/", learn.LearnView.as_view()),
    path("learn/lessons/<slug:slug>/", learn.LessonView.as_view()),
    path("learn/chats/<slug:slug>/", learn.ScenarioView.as_view()),
    path("alerts/", alerts.AlertsView.as_view()),
    path("alerts/subscribe/", alerts.SubscribeView.as_view()),
    path("alerts/manage/", alerts.ManageView.as_view()),
    path("alerts/stop/", alerts.OneClickStopView.as_view()),
    path("family/", family.FamilyView.as_view()),
    path("family/invite/", family.InviteView.as_view()),
    path("family/join/", family.JoinView.as_view()),
    path("family/<int:pk>/", family.PairView.as_view()),
    path("family/ask/", family.AskView.as_view()),
    path("family/answer/<int:pk>/", family.AnswerView.as_view()),
    path("desk/alerts/", alerts.DeskAlertsView.as_view()),
    path("desk/alerts/<str:public_id>/", alerts.DeskAlertView.as_view()),
    path("desk/alerts/<str:public_id>/send/", alerts.SendAlertView.as_view()),
    path("desk/look/", look.LookView.as_view()),
    path("desk/homepage/", look.HomepageView.as_view()),
    path("desk/queue/", desk.QueueView.as_view()),
    path("desk/stories/<str:public_id>/", desk.DeskStoryView.as_view()),
    path("desk/stories/<str:public_id>/decide/", desk.DecideStoryView.as_view()),
    path("desk/stories/<str:public_id>/contact/", desk.RevealContactView.as_view()),
    path("desk/evidence/view/<str:token>/", desk.EvidenceFileView.as_view()),
    path("desk/evidence/<int:pk>/", desk.EvidenceView.as_view()),
    path("desk/reports/<int:pk>/", desk.DecideReportView.as_view()),
    path("desk/comments/<int:pk>/", desk.DecideCommentView.as_view()),
    path("desk/disputes/<int:pk>/", desk.ResolveDisputeView.as_view()),
    path("desk/items/", collector.DeskItemsView.as_view()),
    path("desk/items/<str:public_id>/decide/", collector.DecideItemView.as_view()),
    path("desk/sources/", collector.SourcesView.as_view()),
    path("desk/sources/<int:pk>/", collector.SourceView.as_view()),
    path("desk/sources/<int:pk>/run/", collector.RunNowView.as_view()),
    path("desk/trends/", pages.DeskTrendsView.as_view()),
    path("desk/trends/<int:pk>/", pages.DeskTrendView.as_view()),
    path("desk/audit/", desk.AuditView.as_view()),
]
