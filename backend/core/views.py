from django.http import JsonResponse, HttpResponseBadRequest, HttpResponseNotFound
from django.views.decorators.http import require_http_methods
from django.utils import timezone
import json
import os
import requests

from documents.models import Document

@require_http_methods(["GET"])
def health_check(request):
    """Health check endpoint"""
    return JsonResponse({"status": "ok"})

@require_http_methods(["GET"])
def provider_status(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    ollama_status = {'enabled': True, 'available': False, 'models': []}
    try:
        base_url = os.getenv('OLLAMA_BASE_URL', 'http://localhost:11434').rstrip('/')
        response = requests.get(f'{base_url}/api/tags', timeout=2)
        response.raise_for_status()
        models = response.json().get('models', [])
        ollama_status['available'] = True
        ollama_status['models'] = [
            {'name': model.get('name'), 'size': model.get('size')}
            for model in models
            if model.get('name')
        ]
    except requests.exceptions.RequestException:
        pass
    groq_configured = bool(os.getenv('GROQ_API_KEY'))
    groq_models = []
    if groq_configured:
        configured_model = os.getenv('GROQ_MODEL', 'openai/gpt-oss-20b')
        candidate_models = [configured_model, 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b']
        seen = set()
        for name in candidate_models:
            if name and name not in seen:
                seen.add(name)
                groq_models.append({'name': name})
    return JsonResponse({
        'mode': 'automatic',
        'fallback': os.getenv('AI_FALLBACK_ENABLED', 'true').lower() not in {'0', 'false', 'no'},
        'providers': {
            'groq': {
                'enabled': groq_configured,
                'available': groq_configured,
                'models': groq_models,
            },
            'ollama': ollama_status,
        },
    })

@require_http_methods(["GET"])
def document_list(request):
    """Return list of documents with key metadata"""
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    docs = Document.objects.filter(owner=request.user).values(
        "id",
        "title",
        "original_filename",
        "status",
        "uploaded_at",
        "indexed_at",
        "total_pages",
        "total_chunks",
    )
    return JsonResponse(list(docs), safe=False)

from django.views.decorators.csrf import csrf_exempt

@require_http_methods(["POST"])
def chat_api(request):
    """Chat endpoint – expects JSON {"question": "...", "conversation_id": Optional[int]}"""
    from services.rag_service import RAGService
    try:
        payload = json.loads(request.body)
        query = payload.get("question")
        if not query:
            return HttpResponseBadRequest("Missing \"question\" in payload")
    except json.JSONDecodeError:
        return HttpResponseBadRequest("Invalid JSON payload")

    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    from chatbot.models import Conversation, Message
    conv_id = payload.get("conversation_id")
    conv = Conversation.objects.filter(id=conv_id, owner=request.user).first() if conv_id else None
    conversation_history = []
    if conv:
        conversation_history = list(
            conv.messages.order_by('-created_at', '-pk')
            .values('role', 'content')[:4]
        )
        conversation_history.reverse()

    rag = RAGService()
    rag.user = request.user
    requested_document_ids = list(payload.get('document_ids') or [])
    rag.document_ids = list(
        Document.objects.filter(
            owner=request.user,
            id__in=requested_document_ids,
            status='ready',
        ).values_list('id', flat=True)
    )
    rag.context_mode = payload.get('context_mode')
    rag.provider_mode = payload.get('provider_mode', 'automatic')
    rag.provider = payload.get('provider')
    rag.model = payload.get('model')
    rag.fallback = payload.get('fallback', True)
    response = rag.answer_query(query, conversation_history=conversation_history)

    try:
        if not conv:
            conv = Conversation.objects.create(
                owner=request.user,
                document_context_mode=payload.get('context_mode', 'none'),
                document_ids=payload.get('document_ids', []),
            )
        Message.objects.create(conversation=conv, role='user', content=query)
        if response.get('answer'):
            Message.objects.create(
                conversation=conv,
                role='assistant',
                content=response.get('answer'),
                provider=response.get('provider') or '',
                model=response.get('model') or '',
            )
        response['conversation_id'] = conv.id
    except Exception as exc:
        import logging
        logging.getLogger(__name__).exception('Failed to persist chat conversation')
        return JsonResponse({
            'success': False,
            'error': 'The answer was generated, but the chat conversation could not be saved.',
        }, status=500)

    # Expected response is a dict with keys: success, answer, provider, citations, conversation_id
    return JsonResponse(response)
