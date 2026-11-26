import json
from django.http import JsonResponse, HttpResponseNotFound, HttpResponseBadRequest
from django.views.decorators.http import require_http_methods
from .models import Conversation, Message

@require_http_methods(["GET", "POST"])
def conversations_list_create(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    if request.method == "GET":
        convs = Conversation.objects.filter(owner=request.user).order_by('-created_at')[:50]
        data = []
        for c in convs:
            first_msg = c.messages.filter(role='user').first()
            title = (first_msg.content[:40] + "...") if first_msg else f"Chat #{c.id}"
            data.append({
                'id': c.id,
                'title': title,
                'created_at': c.created_at.isoformat(),
                'message_count': c.messages.count(),
            })
        return JsonResponse(data, safe=False)
    else:  # POST
        try:
            payload = json.loads(request.body or '{}')
        except json.JSONDecodeError:
            payload = {}
        conv = Conversation.objects.create(
            owner=request.user,
            document_context_mode=payload.get('document_context_mode', 'none'),
            document_ids=payload.get('document_ids', []),
        )
        return JsonResponse({
            'id': conv.id,
            'created_at': conv.created_at.isoformat(),
            'document_context_mode': conv.document_context_mode,
            'document_ids': conv.document_ids,
        })

@require_http_methods(["GET", "DELETE"])
def conversation_detail(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    try:
        conv = Conversation.objects.get(pk=pk, owner=request.user)
    except Conversation.DoesNotExist:
        return HttpResponseNotFound('Conversation not found')

    if request.method == "DELETE":
        conv.delete()
        return JsonResponse({'success': True})

    messages = conv.messages.all().order_by('created_at')
    msgs_data = [{
        'id': m.id,
        'role': m.role,
        'content': m.content,
        'provider': m.provider,
        'model': m.model,
        'created_at': m.created_at.isoformat(),
    } for m in messages]

    return JsonResponse({
        'id': conv.id,
        'created_at': conv.created_at.isoformat(),
        'document_context_mode': conv.document_context_mode,
        'document_ids': conv.document_ids,
        'messages': msgs_data,
    })
