import os
from pathlib import Path
from typing import List, Dict

import chromadb
from chromadb.config import Settings
from documents.models import DocumentChunk

class VectorService:
    """Service wrapper around a persistent ChromaDB collection.

    Stores each chunk as a vector with deterministic IDs and metadata.
    """

    def __init__(self):
        project_dir = Path(__file__).resolve().parents[2]
        configured_dir = Path(os.getenv('CHROMA_PERSIST_DIRECTORY', 'vector_store'))
        if not configured_dir.is_absolute():
            configured_dir = project_dir / configured_dir
        self.persist_dir = str(configured_dir.resolve())
        self.collection_name = 'documents'
        self._client = None
        self._collection = None
        self._ensure_collection()

    def _ensure_collection(self):
        if self._client is None:
            self._client = chromadb.PersistentClient(path=self.persist_dir, settings=Settings(anonymized_telemetry=False))
        if self._collection is None:
            self._collection = self._client.get_or_create_collection(
                name=self.collection_name,
                metadata={"hnsw:space": "cosine"},
                embedding_function=None,
            )

    def _make_id(self, document_id: int, page: int, chunk_index: int) -> str:
        return f"doc{document_id}_p{page}_c{chunk_index}"

    def add_vectors(self, vectors: List[Dict]):
        """Add a batch of vectors.
        Each dict must contain: document_id, page, chunk_index, text, embedding.
        """
        ids = []
        embeddings = []
        documents = []
        metadatas = []
        for v in vectors:
            vec_id = self._make_id(v['document_id'], v['page'], v['chunk_index'])
            ids.append(vec_id)
            embeddings.append(v['embedding'].tolist() if hasattr(v['embedding'], 'tolist') else v['embedding'])
            documents.append(v['text'])
            metadatas.append({
                'document_id': v['document_id'],
                'page': v['page'],
                'chunk_index': v['chunk_index'],
            })
        # Upsert – if ID exists it will be replaced, avoiding duplicates
        self._collection.upsert(ids=ids, embeddings=embeddings, documents=documents, metadatas=metadatas)

    def delete_document_vectors(self, document_id: int):
        """Remove all vectors belonging to a document."""
        self._collection.delete(where={"document_id": document_id})

    def search(self, query_embedding, top_k: int = 5, document_ids: List[int] | None = None) -> List[Dict]:
        """Return top‑k most similar chunks.
        Result dict contains: id, document_id, page, chunk_index, text, distance.
        """
        # The relational copy survives deploys and filesystem resets. Search it
        # first so a missing local Chroma index never makes valid uploads vanish.
        durable_chunks = DocumentChunk.objects.all()
        if document_ids:
            durable_chunks = durable_chunks.filter(document_id__in=document_ids)
        query_vector = query_embedding.tolist() if hasattr(query_embedding, 'tolist') else list(query_embedding)
        scored_hits = []
        for chunk in durable_chunks.only('document_id', 'page', 'chunk_index', 'text', 'embedding').iterator(chunk_size=500):
            vector = chunk.embedding
            if not isinstance(vector, list) or len(vector) != len(query_vector) or not vector:
                continue
            try:
                similarity = sum(float(left) * float(right) for left, right in zip(query_vector, vector))
            except (TypeError, ValueError):
                continue
            scored_hits.append({
                'id': f'doc{chunk.document_id}_p{chunk.page}_c{chunk.chunk_index}',
                'document_id': chunk.document_id,
                'page': chunk.page,
                'chunk_index': chunk.chunk_index,
                'text': chunk.text,
                'distance': 1.0 - similarity,
            })
        if scored_hits:
            return sorted(scored_hits, key=lambda hit: hit['distance'])[:top_k]

        # Compatibility fallback for documents indexed before durable chunk
        # storage was added, or for installations with a populated Chroma store.
        where = None
        if document_ids:
            if len(document_ids) == 1:
                where = {"document_id": document_ids[0]}
            else:
                where = {"document_id": {"$in": document_ids}}
        results = self._collection.query(
            query_embeddings=[query_vector],
            n_results=top_k,
            include=['documents', 'metadatas', 'distances'],
            **({"where": where} if where is not None else {}),
        )
        # Chroma returns lists of lists (one per query)
        hits = []
        for i in range(len(results['ids'][0])):
            hits.append({
                'id': results['ids'][0][i],
                'document_id': results['metadatas'][0][i].get('document_id'),
                'page': results['metadatas'][0][i].get('page'),
                'chunk_index': results['metadatas'][0][i].get('chunk_index'),
                'text': results['documents'][0][i],
                'distance': results['distances'][0][i],
            })
        return hits
