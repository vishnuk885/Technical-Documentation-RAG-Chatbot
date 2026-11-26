# backend/documents/views.py
import os
import uuid
import logging
import hashlib
from django.conf import settings
from django.http import FileResponse, JsonResponse, HttpResponseBadRequest, HttpResponseNotFound
from django.views.decorators.http import require_http_methods
from django.core.files.storage import default_storage
from django.db import transaction
from django.utils import timezone

from .models import Document, DocumentChunk

logger = logging.getLogger(__name__)
MAX_UPLOAD_SIZE = int(os.getenv('MAX_UPLOAD_SIZE', str(20 * 1024 * 1024)))

@require_http_methods(["GET"])
def document_list_api(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    docs = Document.objects.filter(owner=request.user).values(
        'id', 'title', 'original_filename', 'status', 'uploaded_at', 'indexed_at', 'total_pages', 'total_chunks'
    )
    return JsonResponse(list(docs), safe=False)

@require_http_methods(["POST"])
def document_upload(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    uploaded_file = request.FILES.get('file')
    if not uploaded_file:
        return HttpResponseBadRequest('No file provided')
    if uploaded_file.size > MAX_UPLOAD_SIZE:
        return HttpResponseBadRequest('File exceeds maximum allowed size')
    if not uploaded_file.name.lower().endswith('.pdf'):
        return HttpResponseBadRequest('Only PDF files are accepted')

    file_hash = hashlib.sha256()
    for chunk in uploaded_file.chunks():
        file_hash.update(chunk)
    file_hash = file_hash.hexdigest()
    duplicate = Document.objects.filter(owner=request.user, file_hash=file_hash).first()
    if duplicate and duplicate.status == 'ready':
        return JsonResponse({
            'success': False,
            'duplicate': True,
            'document_id': duplicate.id,
            'error': 'This exact file is already in your document library.',
        }, status=409)

    uploaded_file.seek(0)
    # Generate safe stored filename
    ext = os.path.splitext(uploaded_file.name)[1]
    stored_name = f"{uuid.uuid4().hex}{ext}"
    stored_path = os.path.join('uploads', stored_name)
    full_path = default_storage.save(stored_path, uploaded_file)
    absolute_path = default_storage.path(full_path)

    if duplicate:
        # Re-uploading a stuck/error document retries its interrupted indexing.
        previous_path = duplicate.file_path
        duplicate.title = uploaded_file.name
        duplicate.original_filename = uploaded_file.name
        duplicate.stored_filename = stored_name
        duplicate.file_path = absolute_path
        duplicate.file_size = uploaded_file.size
        duplicate.status = 'processing'
        duplicate.total_pages = 0
        duplicate.total_chunks = 0
        duplicate.indexed_at = None
        duplicate.error_message = ''
        duplicate.save()
        duplicate.chunks.all().delete()
        if previous_path and os.path.realpath(previous_path) != os.path.realpath(absolute_path):
            try:
                os.remove(previous_path)
            except OSError:
                logger.warning('Could not remove previous upload at %s', previous_path)
        document = duplicate
    else:
        document = Document.objects.create(
            title=uploaded_file.name,
            original_filename=uploaded_file.name,
            stored_filename=stored_name,
            file_path=absolute_path,
            file_size=uploaded_file.size,
            file_hash=file_hash,
            status='processing',
            owner=request.user,
        )

    vector_store = None
    try:
        # Document processing dependencies are needed only for an upload, not
        # for Django's URL import or authentication requests.
        from services.pdf_service import PDFService
        from services.chunking_service import ChunkingService
        from services.vector_service import VectorService

        # PDF extraction
        pdf_service = PDFService()
        pages = pdf_service.extract_pages(absolute_path)
        document.total_pages = len(pages)
        document.save(update_fields=['total_pages'])
        pdf_metadata = pdf_service.extract_metadata(absolute_path)
        if isinstance(pdf_metadata, dict):
            document.author = (pdf_metadata.get('author') or '')[:255]
        # Chunking
        chunker = ChunkingService()
        chunks = []
        for page_num, text in enumerate(pages, start=1):
            page_chunks = chunker.chunk_text(text, page_num)
            chunks.extend(page_chunks)
        document.total_chunks = len(chunks)
        document.save(update_fields=['total_chunks'])
        if not chunks:
            raise ValueError('No readable text was found in the PDF.')

        # Embedding and vector store
        # Import the ML stack only when indexing a document. Importing it while
        # Django loads the URL configuration can exhaust small production
        # instances before lightweight endpoints (auth, health) can run.
        from services.embedding_service import EmbeddingService

        embedder = EmbeddingService()
        embeddings = embedder.embed_documents([chunk['text'] for chunk in chunks])
        if len(embeddings) != len(chunks):
            raise RuntimeError('Embedding model returned an unexpected number of vectors.')

        # Keep searchable text and embeddings in the durable application
        # database. Chroma remains a local acceleration/index layer, but its
        # filesystem may be reset by a hosted redeploy or instance restart.
        DocumentChunk.objects.bulk_create([
            DocumentChunk(
                document=document,
                page=chunk['page'],
                chunk_index=chunk['index'],
                text=chunk['text'],
                embedding=embedding.tolist() if hasattr(embedding, 'tolist') else list(embedding),
            )
            for chunk, embedding in zip(chunks, embeddings)
        ], batch_size=200)

        vectors = []
        for chunk, embedding in zip(chunks, embeddings):
            vectors.append({
                'document_id': document.id,
                'page': chunk['page'],
                'chunk_index': chunk['index'],
                'text': chunk['text'],
                'embedding': embedding,
            })

        vector_store = VectorService()
        vector_store.add_vectors(vectors)
        document.status = 'ready'
        document.indexed_at = timezone.now()
        document.save()
    except Exception as e:
        logger.exception('Document indexing failed for document %s', document.id)
        document.status = 'error'
        document.error_message = str(e)
        document.save()
        document.chunks.all().delete()
        # Cleanup file and any partially added vectors
        if vector_store is not None:
            try:
                vector_store.delete_document_vectors(document.id)
            except Exception:
                logger.exception('Failed to clean up vectors for document %s', document.id)
        if os.path.exists(absolute_path):
            try:
                os.remove(absolute_path)
            except OSError:
                logger.exception('Failed to clean up uploaded file for document %s', document.id)
        return JsonResponse({'success': False, 'error': str(e)}, status=500)

    return JsonResponse({'success': True, 'document_id': document.id})

@require_http_methods(["GET"])
def document_detail(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    try:
        doc = Document.objects.get(pk=pk, owner=request.user)
    except Document.DoesNotExist:
        return HttpResponseNotFound('Document not found')
    return JsonResponse({
        'id': doc.id,
        'title': doc.title,
        'original_filename': doc.original_filename,
        'file_size': doc.file_size,
        'status': doc.status,
        'total_pages': doc.total_pages,
        'total_chunks': doc.total_chunks,
        'uploaded_at': doc.uploaded_at.isoformat() if doc.uploaded_at else None,
        'indexed_at': doc.indexed_at.isoformat() if doc.indexed_at else None,
        'error_message': doc.error_message,
    })

@require_http_methods(["GET"])
def document_file(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    try:
        doc = Document.objects.get(pk=pk, owner=request.user)
    except Document.DoesNotExist:
        return HttpResponseNotFound('Document not found')

    file_path = os.path.realpath(doc.file_path)
    media_root = os.path.realpath(settings.MEDIA_ROOT)
    try:
        if os.path.commonpath([media_root, file_path]) != media_root:
            return HttpResponseNotFound('Document file not found')
    except ValueError:
        return HttpResponseNotFound('Document file not found')

    try:
        pdf_file = open(file_path, 'rb')
    except OSError:
        return HttpResponseNotFound('Document file not found')

    response = FileResponse(
        pdf_file,
        content_type='application/pdf',
        as_attachment=False,
        filename=doc.original_filename,
    )
    response['X-Content-Type-Options'] = 'nosniff'
    return response

@require_http_methods(["POST", "DELETE"])
def document_delete(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    try:
        doc = Document.objects.get(pk=pk, owner=request.user)
    except Document.DoesNotExist:
        return HttpResponseNotFound('Document not found')
    # Delete vectors
    try:
        from services.vector_service import VectorService

        vector_store = VectorService()
        vector_store.delete_document_vectors(doc.id)
    except Exception:
        logger.exception('Failed to delete vectors for document %s', doc.id)
        return JsonResponse({'success': False, 'error': 'The document vectors could not be removed.'}, status=500)
    # Delete file
    if doc.file_path and os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except OSError:
            logger.exception('Failed to delete uploaded file for document %s', doc.id)
            doc.error_message = 'Document vectors removed, but the uploaded file could not be deleted.'
            doc.save(update_fields=['error_message'])
            return JsonResponse({'success': False, 'error': 'The uploaded file could not be removed.'}, status=500)
    doc.delete()
    return JsonResponse({'success': True})
