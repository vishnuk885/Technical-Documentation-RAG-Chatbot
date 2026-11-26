from django.urls import path, include
from . import views
from accounts import views as account_views

urlpatterns = [
    path('health/', views.health_check, name='health'),
    path('providers/', views.provider_status, name='provider_status'),
    path('documents/', include('documents.urls')),
    path('chat/', views.chat_api, name='api_chat'),
    path('auth/', include('accounts.urls')),
    path('conversations/', include('chatbot.urls')),
    path('register/', account_views.register, name='api_register'),
    path('login/', account_views.login_view, name='api_login'),
    path('logout/', account_views.logout_view, name='api_logout'),
    path('current_user/', account_views.current_user, name='api_current_user'),
]
