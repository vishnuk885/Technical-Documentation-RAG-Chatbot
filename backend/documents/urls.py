# backend/documents/urls.py
from django.urls import path
from . import views

urlpatterns = [
    path('', views.document_list_api, name='api_documents'),
    path('upload/', views.document_upload, name='document_upload'),
    path('<int:pk>/file/', views.document_file, name='document_file'),
    path('<int:pk>/', views.document_detail, name='document_detail'),
    path('<int:pk>/delete/', views.document_delete, name='document_delete'),
]
