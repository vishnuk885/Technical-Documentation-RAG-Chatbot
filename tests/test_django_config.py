
import os
import json
import pytest
from django.conf import settings
from django.test import Client

def test_settings_installed_apps():
    """Check that required apps are present in INSTALLED_APPS."""
    required = {'documents', 'chatbot', 'core'}
    assert required.issubset(set(settings.INSTALLED_APPS))

def test_debug_default_true():
    assert settings.DEBUG is True

def test_media_root_is_absolute():
    assert os.path.isabs(str(settings.MEDIA_ROOT))

@pytest.mark.parametrize('origin', [
    'http://localhost:5174',
    'http://127.0.0.1:5174',
])
def test_registration_accepts_vite_5174_csrf_origin(origin):
    client = Client(enforce_csrf_checks=True)
    csrf_response = client.get('/api/auth/csrf/')

    response = client.post(
        '/api/auth/register/',
        data=json.dumps({}),
        content_type='application/json',
        HTTP_ORIGIN=origin,
        HTTP_X_CSRFTOKEN=csrf_response.json()['csrfToken'],
    )

    assert response.status_code == 400
    assert response.json()['error'] == 'Username and password required'
