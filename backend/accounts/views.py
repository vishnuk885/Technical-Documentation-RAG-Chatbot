from django.contrib.auth import get_user_model, authenticate, login, logout
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_exempt
from django.views.decorators.http import require_http_methods
from django.middleware.csrf import get_token
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
import json

User = get_user_model()

@require_http_methods(["GET"])
@ensure_csrf_cookie
def get_csrf(request):
    token = get_token(request)
    return JsonResponse({'csrfToken': token})

@csrf_exempt
@require_http_methods(["POST"])
def register(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON body'}, status=400)
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    if not username or not password:
        return JsonResponse({'error': 'Username and password required'}, status=400)
    if User.objects.filter(username=username).exists():
        return JsonResponse({'error': 'Username already taken'}, status=400)
    try:
        validate_password(password, user=User(username=username))
    except ValidationError as exc:
        return JsonResponse({'error': ' '.join(exc.messages)}, status=400)
    user = User.objects.create_user(username=username, password=password)
    login(request, user)
    return JsonResponse({'success': True, 'user_id': user.id, 'username': user.username})

@csrf_exempt
@require_http_methods(["POST"])
def login_view(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON body'}, status=400)
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({'error': 'Invalid username or password'}, status=401)
    login(request, user)
    return JsonResponse({'success': True, 'user_id': user.id, 'username': user.username})

@require_http_methods(["POST"])
def logout_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Not logged in'}, status=401)
    logout(request)
    return JsonResponse({'success': True})

@require_http_methods(["GET"])
def current_user(request):
    if not request.user.is_authenticated:
        return JsonResponse({'authenticated': False, 'user': None}, status=200)
    return JsonResponse({
        'authenticated': True,
        'user': {
            'id': request.user.id,
            'username': request.user.username,
            'email': getattr(request.user, 'email', ''),
            'is_staff': request.user.is_staff,
            'date_joined': request.user.date_joined.isoformat() if request.user.date_joined else None,
        }
    })
