from django.urls import path
from . import views

urlpatterns = [
    path('', views.conversations_list_create, name='conversations_list_create'),
    path('<int:pk>/', views.conversation_detail, name='conversation_detail'),
]
