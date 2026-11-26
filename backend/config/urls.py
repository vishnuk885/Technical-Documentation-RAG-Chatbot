from django.urls import path, include

urlpatterns = [
    path('', include('core.urls')),
    path('api/', include('core.api_urls')),
    path('documents/', include('documents.urls')),
]
