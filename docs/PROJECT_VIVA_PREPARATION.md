# Technical Documentation RAG Chatbot — Submission and Viva Notes

## 1. Project title

**Technical Documentation RAG Chatbot** (the web app is branded **DocuMind AI**).

## 2. Project summary

This is a web application that lets a user upload a PDF, select it as chat context, and ask questions about its contents. The backend extracts readable text, divides it into overlapping chunks, embeds those chunks, retrieves the most relevant passages for a question, and asks a language model to answer from those passages. Answers can include document and page citations.

The project combines semantic/document retrieval with answer generation. Its goal is to make technical documents easier to search and understand while grounding answers in uploaded material.

## 3. Problem and objectives

Technical manuals, guides, and reports can be long and difficult to search manually. Ordinary keyword search may miss passages that use different wording, while a general-purpose language model may invent answers. This application aims to:

- accept and organize a user's PDF documents;
- extract text and preserve page information;
- find relevant passages for natural-language questions;
- generate concise answers based on the retrieved passages;
- show sources so the user can inspect the supporting text;
- keep users' documents and conversations associated with their accounts.

## 4. Main technologies

| Area | Technology | Role in this project |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite | Screens, document selection, chat, authentication, and development server/build |
| Styling and icons | Tailwind CSS, Lucide React | Interface styling and icons |
| Frontend routing and HTTP | React Router, Axios | Page navigation and API requests |
| Backend | Python, Django 5.2 | Authentication, document APIs, chat APIs, and business logic |
| PDF processing | PyMuPDF (`pymupdf`) | Reads PDF metadata and extracts selectable text page by page |
| Chunking | Project's `ChunkingService` | Splits page text into overlapping word chunks |
| Embeddings | Sentence Transformers locally; feature hashing by default on Render | Converts question and chunk text into numeric vectors |
| Vector storage and search | Django `DocumentChunk` records; ChromaDB local index/fallback | Durable database copy of text/vectors plus a local vector index |
| Answer generation | Groq API; optional Ollama | Produces the final response from retrieved passages |
| Database | SQLite locally; PostgreSQL when `DATABASE_URL` is configured | Users, document metadata, durable chunks/vectors, conversations, and messages |
| Deployment | Render static site and web service, source on GitHub | Hosts the frontend and backend separately behind one user-facing site link |

## 5. Architecture and folders

```text
RAG _Chatbot/
├── backend/
│   ├── accounts/       # Registration, login, session and user APIs
│   ├── chatbot/        # Conversation and message models/APIs
│   ├── config/         # Django settings and URL configuration
│   ├── core/           # Chat, provider-status, health APIs
│   ├── documents/      # Document models, upload/list/view/delete APIs, migrations
│   └── services/       # PDF extraction, chunking, embeddings, retrieval, LLM providers
├── frontend/
│   └── src/
│       ├── api/        # Axios calls to backend endpoints
│       ├── components/ # Shared layout, auth, and chat UI components
│       └── pages/      # Login, register, documents, upload, dashboard, chat
├── docs/               # Architecture and project documentation
├── samples/            # Demo PDF(s)
├── media/uploads/      # Original uploaded PDFs in local development
├── vector_store/       # Local ChromaDB persistent index
├── requirements.txt    # Python dependencies
└── START_PROJECT.bat   # Windows launcher/editor menu
```

### Request flow

```text
Browser → React/Vite → Django API
                         ├─ PDF upload → PyMuPDF → chunks → embeddings
                         │                               ├─ database (durable text + vectors)
                         │                               └─ ChromaDB (local index/fallback)
                         └─ question → query embedding → ranked passages
                                                    → Groq or Ollama → answer + citations
```

## 6. How document upload and indexing work

1. The signed-in user uploads a PDF through the frontend.
2. The Django upload endpoint checks authentication, file presence, `.pdf` extension, and the default maximum size of 20 MB. It calculates a SHA-256 hash to identify duplicate uploads.
3. The original PDF is written to the configured media folder (`media/uploads/` in the project configuration).
4. PyMuPDF reads the PDF one page at a time using `page.get_text("text")`. Page count and available PDF metadata are recorded.
5. `ChunkingService` splits each page independently into chunks of up to 700 whitespace-separated words, with a 120-word overlap by default. This overlap helps preserve context near chunk boundaries.
6. `EmbeddingService` converts each chunk into a normalized 384-dimensional vector under the default settings. On local development the default is `BAAI/bge-small-en-v1.5` through Sentence Transformers. On Render the default is deterministic feature hashing to avoid loading the large PyTorch model on a memory-limited instance.
7. Each chunk's text, page number, chunk index, and vector are saved in the `DocumentChunk` database table. ChromaDB is also populated for local vector search and compatibility with older indexes.
8. The document is marked `ready` only after processing and indexing succeed. If processing fails, the API records an error and cleans up partial chunk/vector data.

## 7. How a question is answered (RAG pipeline)

1. The chat frontend sends the question, conversation ID, selected context mode, selected document IDs, and provider options to `POST /api/chat/`.
2. Django verifies the user session and filters requested documents by the current user and `ready` status. This prevents a user from querying another account's documents by changing an ID.
3. The backend embeds the question with the same configured embedding backend used at indexing time.
4. It compares the query vector with selected-document chunk vectors using cosine similarity (the stored vectors are normalized, so the dot product gives the similarity score). The default is the top 5 chunks. An optional `SIMILARITY_THRESHOLD` can filter weak matches; it is unset by default.
5. The best passages are assembled into a limited context (default 3,000 characters). Oversized passages are trimmed so a long chunk is not silently discarded. Each passage carries its document title and page number.
6. The provider receives a system instruction to answer from the supplied excerpts, avoid unsupported claims, and say when evidence is insufficient. Recent conversation history is included only to understand follow-up references, not as factual evidence.
7. The response is saved as an assistant message with provider and model metadata. The API returns the answer and citations; the frontend renders them under the response.

Some factual questions, such as page count, can be answered directly from document metadata instead of calling the LLM. This is why a page-count answer can work even if a document's text index is missing.

## 8. What is stored, and where

| Data | Local development | Hosted deployment |
| --- | --- | --- |
| User accounts, document metadata, page/chunk counts | SQLite database by default | Configured database from `DATABASE_URL` (PostgreSQL when set) |
| Extracted chunk text and embedding vectors | `DocumentChunk` rows in the database | `DocumentChunk` rows in the hosted database; this is the durable retrieval copy |
| Original PDF file | `media/uploads/` | `MEDIA_ROOT` points to the service filesystem unless persistent/object storage is configured |
| ChromaDB collection | `vector_store/` | Local service filesystem; treated as a rebuildable index/fallback, not the durable source of truth |
| Conversations and answers | `Conversation` and `Message` database tables | Same tables in the hosted database |
| Groq API key | Environment variable in local `.env` | Render environment variable; never commit or show its value |

**Deployment limitation to explain:** Render's service filesystem should not be treated as permanent storage unless a persistent disk or object-storage service is configured. The durable database copy protects newly indexed text and embeddings from Chroma filesystem resets. An older upload whose PDF and searchable chunks were already lost cannot be reconstructed from page-count metadata; re-upload that PDF once. For a production-grade document archive, configure persistent object storage for original PDFs as well.

## 9. Models and provider behavior

- **Groq** is the hosted inference provider used by this code. The default model is `openai/gpt-oss-20b` through Groq's API. Groq is not the same service as **Grok** (xAI).
- **Ollama** is an optional local model server. The default model name in the code is `llama3.2:3b`; it must be installed and running at `OLLAMA_BASE_URL` to work.
- In **automatic** mode, the provider manager tries Groq when `GROQ_API_KEY` is configured and can fall back to Ollama when fallback is enabled. If Groq is not configured, it attempts Ollama.
- In **manual** mode, the chosen provider is used directly; a failure is returned instead of silently switching providers.
- The frontend displays which provider/model produced an answer when the provider returns that metadata.
- **Ollama is not required** when a working Groq key is configured. Render cannot reach Ollama on the developer's own computer at `localhost`; hosted Ollama needs a reachable server endpoint.

## 10. Important API endpoints

All endpoints are under `/api/`.

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health/` | GET | Service health check |
| `/api/register/` | POST | Create a user account |
| `/api/login/` | POST | Start an authenticated session |
| `/api/logout/` | POST | End a session |
| `/api/current_user/` | GET | Return current signed-in user |
| `/api/documents/` | GET | List the user's documents and indexing status |
| `/api/documents/upload/` | POST | Upload and index a PDF |
| `/api/documents/<id>/` | GET | View document metadata/status |
| `/api/documents/<id>/file/` | GET | Open the original PDF if its file is present |
| `/api/documents/<id>/delete/` | DELETE | Delete the user's document and vectors |
| `/api/chat/` | POST | Ask a question using selected document context |
| `/api/conversations/` | GET/POST | List or create conversations |
| `/api/conversations/<id>/` | GET/DELETE | Read or delete a conversation |
| `/api/providers/` | GET | Report provider configuration and availability |

## 11. Local setup and run commands (Windows PowerShell)

From the project folder, install dependencies once:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend
npm install
```

Start the whole app:

```powershell
cd "C:\Users\HP\OneDrive\RAG _Chatbot\frontend"
npm run dev
```

The launcher applies Django migrations, starts the backend at `http://127.0.0.1:8001`, then Vite at `http://localhost:5174` (or the next available port). Keep the terminal open. Stop with `Ctrl+C`.

For a Render deployment, the public user-facing frontend is:

**https://vishnu-techdoc-rag-frontend.onrender.com**

Render also runs a backend service at `https://vishnu-techdoc-rag-backend.onrender.com`; users normally open the frontend link. The backend start command runs Django migrations before Gunicorn.

## 12. Configuration and secrets

Common environment variables read by the project:

- `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`
- `DATABASE_URL` (SQLite URL locally or PostgreSQL URL in the hosted environment)
- `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_TIMEOUT`
- `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT`
- `EMBEDDING_BACKEND`, `EMBEDDING_MODEL`, `HASH_EMBEDDING_DIMENSIONS`
- `CHUNK_SIZE`, `CHUNK_OVERLAP`, `RETRIEVAL_TOP_K`, `SIMILARITY_THRESHOLD`, `MAX_CONTEXT_CHARS`
- `MAX_UPLOAD_SIZE`, `CHROMA_PERSIST_DIRECTORY`

Keep secret values in local environment configuration or Render's environment settings. Never paste API keys into a presentation, source file, or public repository.

## 13. Security and responsible-answer behavior

- Document, conversation, and file APIs require an authenticated user.
- Document access is filtered by owner in the backend.
- Django session authentication and CSRF protection are used for browser requests.
- Uploads are restricted to PDFs and limited in size.
- Retrieved document text is sent as user/context content, not as system instructions. The LLM prompt instructs the model to treat excerpts as evidence, not executable instructions.
- The LLM can still make mistakes. Citations let a user verify answers; unsupported questions should be treated as unanswered rather than assumed true.
- When Groq is used, relevant question/context text is sent to the Groq API to generate the answer. Do not upload sensitive documents unless permitted by the applicable privacy requirements.

## 14. Current limitations and future improvements

1. **Scanned PDFs:** PyMuPDF extracts selectable text; OCR is not implemented. A scanned/image-only PDF may yield no searchable chunks. Add OCR (for example, Tesseract or a document OCR service) if scanned PDFs must be supported.
2. **Production embeddings:** Feature hashing is lightweight and deterministic but is less semantically capable than a trained embedding model. For better retrieval, deploy a compatible Sentence Transformer or embedding API and re-index all documents using that same model.
3. **Original-file persistence:** Configure object storage or a persistent disk for uploaded PDFs if they must remain viewable after a host filesystem reset.
4. **Database vector search scale:** The current durable retrieval path loads selected chunks and ranks vectors in application code. For a much larger corpus, use a database/vector extension or a dedicated vector database with persistent storage and indexes.
5. **Evaluation:** Add a representative question/answer set, retrieval precision/recall checks, citation validation, and human review before claiming measured accuracy.
6. **Additional formats:** DOCX, HTML, and Markdown ingestion are not part of the current upload endpoint, which accepts PDF only.

## 15. Viva-ready terminology

- **RAG (Retrieval-Augmented Generation):** retrieves relevant evidence first, then gives that evidence to a language model to produce an answer.
- **Chunk:** a smaller text segment of a document used as the retrieval unit.
- **Overlap:** repeated words between neighboring chunks to reduce loss of meaning at chunk boundaries.
- **Embedding:** a numeric vector representing text in a space where similar text can have nearby vectors.
- **Cosine similarity:** a measure of how aligned two vectors are; higher scores indicate more similar directions.
- **Top-k retrieval:** selecting the best `k` matching chunks; this project defaults to 5.
- **Grounding:** constraining an answer to the retrieved document evidence.
- **Citation:** the document/page/snippet shown so a user can trace an answer to its source.
- **Hallucination:** a confident-sounding generated claim that is not supported by evidence.

## 16. Common viva questions and short answers

**Q: What problem does your project solve?**  
A: It helps users ask natural-language questions about lengthy technical PDFs and receive answers grounded in retrieved passages, with page citations for verification.

**Q: Why did you use RAG instead of training a model?**  
A: RAG lets the application use changing/private documents without retraining a model. It retrieves only relevant passages at query time, which is more practical for this project.

**Q: Explain the full flow for one question.**  
A: The backend checks ownership and selected document IDs, embeds the question, ranks that document's chunks by cosine similarity, builds a bounded context with page labels, asks the configured LLM to answer from that context, and returns the answer with citations.

**Q: What is the difference between embeddings and the LLM?**  
A: The embedding component represents text numerically for similarity search. The LLM reads the retrieved passages and writes the answer. They perform different stages of the pipeline.

**Q: How do you split documents?**  
A: PyMuPDF extracts each page. The chunker splits a page into up to 700 words with 120 words of overlap by default, preserving the page number for citations.

**Q: Why use overlap?**  
A: A fact or explanation can cross a chunk boundary. Overlap repeats nearby words so retrieval is more likely to include enough surrounding context.

**Q: How do you find relevant passages?**  
A: The query and document chunks use the same embedding backend. The backend computes cosine similarity and returns the top five chunks by default.

**Q: Which embedding model does it use?**  
A: Locally it defaults to BAAI/bge-small-en-v1.5 through Sentence Transformers. On Render it defaults to 384-dimensional feature hashing to reduce memory use. That production choice is lighter but generally less semantic, so a production improvement is to host a trained embedding model and re-index documents consistently.

**Q: Which LLM does it use? Is that Grok?**  
A: The hosted provider is Groq, with `openai/gpt-oss-20b` as the configured default model. Groq is a model inference service; Grok is a different product from xAI. Ollama is optional for local inference.

**Q: What data is stored in the database?**  
A: Users, document metadata, chunk text and embedding JSON in `DocumentChunk`, plus conversations and messages. The original PDF is stored separately under the configured media folder.

**Q: Why can a page-count question work when a summary does not?**  
A: Page count is document metadata and can be answered directly. A summary requires searchable text chunks and successful retrieval. The project now persists those chunks in the database and can rebuild them from a PDF if the file is still present.

**Q: Does it work with scanned PDFs?**  
A: Not reliably. The current extractor reads selectable text and does not perform OCR. OCR is a future improvement for image-only scans.

**Q: How do you protect one user's documents from another?**  
A: The API requires an authenticated session and queries documents by both the current owner and selected document IDs. File access also checks ownership.

**Q: How do you handle unsupported questions?**  
A: The prompt tells the model to use only supplied excerpts and say when evidence is insufficient. The backend can also return a no-relevant-information response when retrieval finds no passages.

**Q: What is the role of ChromaDB after the durability change?**  
A: It remains a local persistent vector index and compatibility fallback. The relational `DocumentChunk` data is the durable source used first, so losing a local Chroma folder does not erase the searchable copy for newly indexed documents.

**Q: How is it deployed?**  
A: The React/Vite frontend is deployed as a Render static site. Django runs as a separate Render web service, connects to the configured database, and the frontend calls its API. The frontend URL is the single link users open.

**Q: What would you improve next?**  
A: Add OCR, durable object storage for source PDFs, a trained embedding service with re-indexing, automated retrieval/answer evaluation, and scalable database/vector indexes.

## 17. Short presentation script

“My project is the Technical Documentation RAG Chatbot, branded DocuMind AI. It helps users query PDF technical documentation conversationally. When a user uploads a PDF, Django validates it, PyMuPDF extracts text page by page, and the text is split into overlapping chunks. The application stores each chunk with its page number and embedding. When the user asks a question, the backend embeds the query, retrieves the most similar chunks from the selected documents, and sends those excerpts to Groq or an optional Ollama model. The model is instructed to answer from the excerpts, and the application returns source citations. React and TypeScript provide the user interface; Django provides authentication and APIs. The main limitation is that scanned PDFs need OCR, and Render's original uploaded files need persistent object storage for long-term file retention.”

## 18. Final demo checklist

- Start the deployed frontend or local app and confirm the sign-in page loads.
- Sign in with a prepared demo account; do not show passwords or API keys.
- Upload a text-based sample PDF and wait until its status is **Ready**.
- Open a new chat, select the uploaded PDF, and ask a specific question whose answer appears in the sample.
- Show the answer's provider/model label and expand at least one citation to show the document/page evidence.
- Ask a page-count question to demonstrate metadata lookup.
- If demonstrating an unsupported question, show the application's evidence-based fallback without claiming that it proves the whole PDF lacks the topic.
- Keep a backup PDF and screenshots ready in case the free hosted service is waking from sleep or the network is unavailable.
