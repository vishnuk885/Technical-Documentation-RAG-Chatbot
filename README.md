# RAG Chatbot

Technical-documentation RAG chatbot with a Django API and React frontend.

## Project layout

- `backend/` — Django API, authentication, chat, and document endpoints.
- `frontend/` — React, TypeScript, and Vite web app.
- `docs/` — architecture and project documentation.
- `docs/PROJECT_VIVA_PREPARATION.md` — project overview, technical flow, storage, setup, limitations, demo checklist, and viva questions.
- `samples/` — sample documents for demos.
- `tests/` — backend tests.
- `media/uploads/` — original uploaded PDFs in local development; configure persistent/object storage for hosted retention.
- `vector_store/` — local ChromaDB index; durable searchable chunk text and embeddings are stored in the database.
- `.venv/` — local Python environment.
- `START_PROJECT.bat` — Windows launcher and editor menu.

## Run locally

From PowerShell, start both services with one command:

```powershell
cd "C:\Users\HP\OneDrive\RAG _Chatbot\frontend"
npm run dev
```

The command applies Django migrations, starts Django on port `8001`, waits for its health endpoint, then starts Vite on port `5174` (or the next free port if `5174` is already occupied). Open the Local URL printed by Vite. Press `Ctrl+C` to stop the services.

You can also run `START_PROJECT.bat` from the project root and choose **Run the app**; use the Local URL printed in its terminal.

For first-time setup, run these from the project root:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend
npm install
npm run dev
```

Copy `.env.example` to `.env` only if `.env` does not already exist.

To run only Vite, use `npm run dev:frontend`; Django must already be running on port `8001`.

## Tests

Run backend tests from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest
```
