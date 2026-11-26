
import os
import io
import json
import pytest
from unittest import mock
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.test import Client
from documents.models import Document
from services.pdf_service import PDFService
from services.chunking_service import ChunkingService
from services.embedding_service import EmbeddingService
from services.vector_service import VectorService
from services.rag_service import RAGService
from services.llm.ollama_provider import OllamaProvider

@pytest.fixture
def client():
    return Client()

def test_document_model_fields():
    fields = {f.name for f in Document._meta.get_fields()}
    expected = {'id', 'title', 'original_filename', 'stored_filename', 'file_path', 'file_size', 'status',
                'total_pages', 'total_chunks', 'uploaded_at', 'indexed_at', 'error_message'}
    assert expected.issubset(fields)

def test_pdf_service_extraction(tmp_path):
    # Create a tiny PDF with PyMuPDF (mocked) – we will mock fitz.open
    with mock.patch('pymupdf.open') as mock_open:
        mock_doc = mock.Mock()
        mock_doc.page_count = 2
        mock_page1 = mock.Mock()
        mock_page1.get_text.return_value = 'Page one text.'
        mock_page2 = mock.Mock()
        mock_page2.get_text.return_value = ''
        mock_doc.load_page.side_effect = [mock_page1, mock_page2]
        mock_open.return_value = mock_doc
        service = PDFService()
        pages = service.extract_pages('dummy.pdf')
        assert pages == ['Page one text.', '']
        mock_doc.close.assert_called_once()

def test_chunking_service_basic():
    cs = ChunkingService()
    cs.chunk_size = 5
    cs.overlap = 2
    text = 'one two three four five six seven eight nine'
    chunks = cs.chunk_text(text, page_number=1)
    # Expected chunks: ['one two three four five', 'four five six seven eight', 'seven eight nine']
    assert len(chunks) == 3
    assert chunks[0]['text'] == 'one two three four five'
    assert chunks[1]['text'] == 'four five six seven eight'
    assert chunks[2]['text'] == 'seven eight nine'

def test_embedding_service_lazy_load(monkeypatch):
    # Mock SentenceTransformer
    mock_model = mock.Mock()
    mock_model.encode.return_value = [[0.1, 0.2, 0.3]]
    monkeypatch.setattr(EmbeddingService, '_model', None)
    monkeypatch.setattr('sentence_transformers.SentenceTransformer', lambda name: mock_model)
    es = EmbeddingService()
    emb = es.embed_query('test')
    assert isinstance(emb, list) or isinstance(emb, (list, tuple))
    mock_model.encode.assert_called_once()

def test_embedding_service_reports_missing_model(monkeypatch):
    monkeypatch.setattr(EmbeddingService, '_model', None)
    monkeypatch.setattr(
        'sentence_transformers.SentenceTransformer',
        mock.Mock(side_effect=OSError('model unavailable')),
    )

    with pytest.raises(RuntimeError, match='Unable to load embedding model'):
        EmbeddingService().embed_documents(['sample text'])

@pytest.mark.django_db
def test_document_upload_embeds_chunks_in_batch(client, monkeypatch, tmp_path):
    user = get_user_model().objects.create_user(username='upload_tester', password='test-password')
    client.force_login(user)

    embedder = mock.Mock()
    embedder.embed_documents.return_value = [[0.1, 0.2, 0.3]]
    vector_store = mock.Mock()
    monkeypatch.setattr(
        'documents.views.PDFService',
        lambda: mock.Mock(extract_pages=lambda path: ['Technical documentation content.']),
    )
    monkeypatch.setattr('documents.views.EmbeddingService', lambda: embedder)
    monkeypatch.setattr('documents.views.VectorService', lambda: vector_store)

    uploaded_file = SimpleUploadedFile(
        'manual.pdf',
        b'%PDF-1.4 test document',
        content_type='application/pdf',
    )
    with override_settings(MEDIA_ROOT=tmp_path):
        response = client.post('/api/documents/upload/', {'file': uploaded_file})

    assert response.status_code == 200
    result = response.json()
    assert result['success'] is True
    embedder.embed_documents.assert_called_once_with(['Technical documentation content.'])
    vectors = vector_store.add_vectors.call_args.args[0]
    assert vectors[0]['embedding'] == [0.1, 0.2, 0.3]
    assert Document.objects.get(pk=result['document_id']).status == 'ready'

def test_vector_service_add_and_search(monkeypatch):
    # Mock chromadb.PersistentClient
    mock_collection = mock.Mock()
    mock_client = mock.Mock()
    mock_client.get_or_create_collection.return_value = mock_collection
    monkeypatch.setattr('chromadb.PersistentClient', lambda path, settings: mock_client)
    vs = VectorService()
    vectors = [{
        'document_id': 1,
        'page': 1,
        'chunk_index': 0,
        'text': 'sample',
        'embedding': [0.1, 0.2, 0.3],
    }]
    vs.add_vectors(vectors)
    mock_collection.upsert.assert_called_once()
    mock_collection.query.return_value = {
        'ids': [['doc1_p1_c0']],
        'documents': [['sample']],
        'metadatas': [[{'document_id': 1, 'page': 1, 'chunk_index': 0}]],
        'distances': [[0.1]],
    }
    hits = vs.search([0.1, 0.2, 0.3])
    assert hits[0]['document_id'] == 1
    assert hits[0]['id'] == 'doc1_p1_c0'
    assert 'ids' not in mock_collection.query.call_args.kwargs['include']

def test_ollama_provider_requests_non_streaming_response(monkeypatch):
    monkeypatch.delenv('OLLAMA_MODEL', raising=False)
    response = mock.Mock()
    response.json.return_value = {'message': {'content': 'Ready.'}}
    post = mock.Mock(return_value=response)
    monkeypatch.setattr('services.llm.ollama_provider.requests.post', post)

    provider = OllamaProvider()
    result = provider.generate('system', 'question')

    assert provider.model == 'llama3.2:3b'
    assert result['answer'] == 'Ready.'
    assert post.call_args.kwargs['json']['stream'] is False
    assert post.call_args.kwargs['json']['keep_alive'] == '30m'
    assert post.call_args.kwargs['json']['options']['num_predict'] == 192

@pytest.mark.django_db
def test_rag_answers_document_wide_facts_from_pdf(tmp_path, monkeypatch):
    import pymupdf

    pdf_path = tmp_path / 'manual.pdf'
    pdf = pymupdf.open()
    pdf.new_page().insert_text(
        (50, 72),
        'CHAPTER 1\nDeveloper Guidelines\n'
        '1. User documentation: Guides for end users.\n'
        '2. Developer documentation: Instructions for developers.\n'
        '3. Administration documentation: Installation and maintenance.',
    )
    pdf.new_page().insert_text(
        (50, 72),
        'Chapter 2. Operational Guidelines\nThe exact term Vishnu appears here.',
    )
    pdf.set_metadata({'author': 'Ada Lovelace'})
    pdf.save(str(pdf_path))
    pdf.close()

    Document.objects.create(
        title='manual.pdf',
        original_filename='manual.pdf',
        stored_filename='manual.pdf',
        file_path=str(pdf_path),
        file_size=pdf_path.stat().st_size,
        status='ready',
        total_pages=2,
        total_chunks=2,
    )
    embedder = mock.Mock()
    monkeypatch.setattr('services.embedding_service.EmbeddingService', lambda: embedder)
    monkeypatch.setattr('services.vector_service.VectorService', lambda: mock.Mock())
    monkeypatch.setattr('services.llm.provider_manager.ProviderManager', lambda: mock.Mock())
    rag = RAGService()

    page_answer = rag.answer_query('How many pages does the document contain?')
    chapter_answer = rag.answer_query('How many chapters are there?')
    author_answer = rag.answer_query('Who are the authors of the document?')
    term_answer = rag.answer_query('Does this document contain Vishnu?')
    absent_term_answer = rag.answer_query('Does this document contain Merlin?')
    endpoint_answer = rag.answer_query('What are the main endpoints in the documentation?')

    assert 'contains 2 pages' in page_answer['answer']
    assert 'contains 2 chapters' in chapter_answer['answer']
    assert [citation['page'] for citation in chapter_answer['citations']] == [1, 2]
    assert 'Ada Lovelace' in author_answer['answer']
    assert 'appears' in term_answer['answer']
    assert term_answer['citations'][0]['page'] == 2
    assert 'No exact occurrence' in absent_term_answer['answer']
    assert 'no http method/path api endpoints' in endpoint_answer['answer'].lower()
    assert 'User documentation' in endpoint_answer['answer']
    embedder.embed_query.assert_not_called()

def test_rag_service_no_hits(monkeypatch):
    # Mock services
    mock_embed = mock.Mock()
    mock_embed.embed_query.return_value = [0.1, 0.2, 0.3]
    mock_vector = mock.Mock()
    mock_vector.search.return_value = []
    monkeypatch.setattr('services.embedding_service.EmbeddingService', lambda: mock_embed)
    monkeypatch.setattr('services.vector_service.VectorService', lambda: mock_vector)
    rag = RAGService()
    resp = rag.answer_query('test')
    assert resp['answer'].startswith('No relevant information')

def test_rag_search_is_limited_to_selected_documents(monkeypatch):
    mock_embed = mock.Mock()
    mock_embed.embed_query.return_value = [0.1, 0.2, 0.3]
    mock_vector = mock.Mock()
    mock_vector.search.return_value = [{
        'document_id': 7,
        'page': 1,
        'text': 'Relevant passage.',
        'distance': 0.1,
    }]
    mock_provider = mock.Mock()
    mock_provider.generate.return_value = {
        'answer': 'Answer based on the excerpts.',
        'provider': 'groq',
    }
    monkeypatch.setattr('services.embedding_service.EmbeddingService', lambda: mock_embed)
    monkeypatch.setattr('services.vector_service.VectorService', lambda: mock_vector)
    monkeypatch.setattr('services.rag_service.ProviderManager', lambda: mock_provider)
    monkeypatch.setattr(Document.objects, 'in_bulk', lambda ids: {})

    rag = RAGService()
    rag.document_ids = [7, 11]
    response = rag.answer_query('What does the document say?')

    assert response['success'] is True
    mock_vector.search.assert_called_once_with(
        [0.1, 0.2, 0.3],
        top_k=5,
        document_ids=[7, 11],
    )

def test_rag_includes_recent_conversation_for_followups(monkeypatch):
    mock_embed = mock.Mock()
    mock_embed.embed_query.return_value = [0.1, 0.2, 0.3]
    mock_vector = mock.Mock()
    mock_vector.search.return_value = [{
        'document_id': 7,
        'page': 1,
        'text': 'Relevant passage.',
        'distance': 0.1,
    }]
    mock_provider = mock.Mock()
    mock_provider.generate.return_value = {
        'answer': 'It is protected by CSRF validation.',
        'provider': 'groq',
    }
    monkeypatch.setattr('services.embedding_service.EmbeddingService', lambda: mock_embed)
    monkeypatch.setattr('services.vector_service.VectorService', lambda: mock_vector)
    monkeypatch.setattr('services.rag_service.ProviderManager', lambda: mock_provider)
    monkeypatch.setattr(Document.objects, 'in_bulk', lambda ids: {})

    response = RAGService().answer_query(
        'What about security?',
        conversation_history=[
            {'role': 'user', 'content': 'How does the login endpoint work?'},
            {'role': 'assistant', 'content': 'It verifies credentials before creating a session.'},
        ],
    )

    assert response['success'] is True
    mock_embed.embed_query.assert_called_once_with(
        'Previous question: How does the login endpoint work?\nFollow-up: What about security?'
    )
    user_prompt = mock_provider.generate.call_args.args[1]
    assert 'How does the login endpoint work?' in user_prompt
    assert 'What about security?' in user_prompt

def test_rag_response_limits_citations_to_three(monkeypatch):
    mock_embed = mock.Mock()
    mock_embed.embed_query.return_value = [0.1, 0.2, 0.3]
    mock_vector = mock.Mock()
    mock_vector.search.return_value = [
        {
            'document_id': 1,
            'page': page,
            'text': f'Relevant passage on page {page}.',
            'distance': 0.1,
        }
        for page in range(1, 6)
    ]
    mock_provider = mock.Mock()
    mock_provider.generate.return_value = {
        'answer': 'Answer based on the excerpts.',
        'provider': 'ollama',
    }
    monkeypatch.setattr('services.embedding_service.EmbeddingService', lambda: mock_embed)
    monkeypatch.setattr('services.vector_service.VectorService', lambda: mock_vector)
    monkeypatch.setattr('services.llm.provider_manager.ProviderManager', lambda: mock_provider)
    monkeypatch.setattr(Document.objects, 'in_bulk', lambda ids: {})

    response = RAGService().answer_query('What does the document say?')

    assert len(response['citations']) == 3

def test_document_fact_response_limits_citations_to_three():
    citations = [
        {'document': 'manual.pdf', 'page': page, 'snippet': f'Page {page}.'}
        for page in range(1, 6)
    ]
    rag = RAGService.__new__(RAGService)
    rag._document_fact_answer = lambda question: {
        'success': True,
        'answer': 'Document fact.',
        'citations': citations,
    }

    response = rag.answer_query('How many pages?')

    assert len(response['citations']) == 3

@pytest.mark.django_db
def test_chat_api_success(monkeypatch, client):
    # Mock RAGService
    mock_rag = mock.Mock()
    mock_rag.answer_query.return_value = {
        'success': True,
        'answer': 'Hello',
        'provider': 'groq',
        'citations': []
    }
    monkeypatch.setattr('services.rag_service.RAGService', lambda: mock_rag)
    user = get_user_model().objects.create_user(username='chat_tester', password='test-password')
    client.force_login(user)
    response = client.post(
        '/api/chat/',
        data=json.dumps({
            'question': 'Hi',
            'context_mode': 'all',
        }),
        content_type='application/json',
    )
    assert response.status_code == 200
    data = json.loads(response.content)
    assert data['answer'] == 'Hello'

@pytest.mark.django_db
def test_chat_api_supplies_owned_conversation_history(monkeypatch, client):
    from chatbot.models import Conversation, Message

    mock_rag = mock.Mock()
    mock_rag.answer_query.return_value = {
        'success': True,
        'answer': 'It uses CSRF protection.',
        'provider': 'groq',
        'citations': [],
    }
    monkeypatch.setattr('services.rag_service.RAGService', lambda: mock_rag)
    user = get_user_model().objects.create_user(username='chat_history_tester', password='test-password')
    client.force_login(user)
    conversation = Conversation.objects.create(owner=user)
    Message.objects.create(
        conversation=conversation,
        role='user',
        content='How does the login endpoint work?',
    )
    Message.objects.create(
        conversation=conversation,
        role='assistant',
        content='It verifies credentials before creating a session.',
    )

    response = client.post(
        '/api/chat/',
        data=json.dumps({
            'question': 'What about security?',
            'conversation_id': conversation.id,
            'context_mode': 'all',
        }),
        content_type='application/json',
    )

    assert response.status_code == 200
    assert mock_rag.answer_query.call_args.kwargs['conversation_history'] == [
        {'role': 'user', 'content': 'How does the login endpoint work?'},
        {'role': 'assistant', 'content': 'It verifies credentials before creating a session.'},
    ]

def test_security_csrf_enforced():
    # POST without CSRF token should be forbidden
    csrf_client = Client(enforce_csrf_checks=True)
    response = csrf_client.post('/api/chat/', data=json.dumps({'question': 'test'}), content_type='application/json')
    # Django returns 403 for missing CSRF token
    assert response.status_code == 403
