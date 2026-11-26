import os
import hashlib
import math
import re
from typing import List

class EmbeddingService:
    """Use lightweight feature hashing in production and BGE locally by default.

    Set ``EMBEDDING_BACKEND=sentence-transformers`` to opt into BGE embeddings
    in production when the host has enough memory for PyTorch and SciPy.
    """

    _model = None

    def __init__(self):
        self.model_name = os.getenv('EMBEDDING_MODEL', 'BAAI/bge-small-en-v1.5')
        self.backend = os.getenv(
            'EMBEDDING_BACKEND',
            'hash'
            if os.getenv('RENDER') or os.getenv('DJANGO_DEBUG', 'True').lower() == 'false'
            else 'sentence-transformers',
        ).strip().lower()
        self.hash_dimensions = max(128, int(os.getenv('HASH_EMBEDDING_DIMENSIONS', '384')))

    def _load_model(self) -> None:
        try:
            # sentence-transformers imports PyTorch and Transformers, which is
            # expensive. Defer it until embedding is actually requested so
            # authentication and other lightweight API routes can start on
            # memory-constrained hosts.
            import sentence_transformers

            model = sentence_transformers.SentenceTransformer(self.model_name)
        except Exception as exc:
            raise RuntimeError(
                f"Unable to load embedding model '{self.model_name}'. "
                "Check network access or download the model before enabling offline mode."
            ) from exc
        self.__class__._model = model
        if hasattr(self.__class__._model, 'eval'):
            self.__class__._model.eval()

    @property
    def model(self):
        if self.__class__._model is None:
            self._load_model()
        return self.__class__._model

    def _hash_embed(self, texts: List[str]) -> List[List[float]]:
        """Create normalized feature-hash vectors without loading ML libraries.

        This keeps cloud ingestion usable on memory-constrained hosts. Local
        installs can keep using Sentence-Transformers for semantic embeddings.
        """
        vectors = []
        for text in texts:
            vector = [0.0] * self.hash_dimensions
            words = re.findall(r"[a-z0-9]+", text.lower())
            features = [(f'w:{word}', 1.0) for word in words]
            features.extend((f'b:{left}_{right}', 0.7) for left, right in zip(words, words[1:]))
            for word in words:
                if len(word) >= 4:
                    padded = f'^{word}$'
                    features.extend((f'c:{padded[i:i + 3]}', 0.15) for i in range(len(padded) - 2))
            for feature, weight in features:
                digest = hashlib.blake2b(feature.encode('utf-8'), digest_size=8).digest()
                value = int.from_bytes(digest, 'little')
                vector[value % self.hash_dimensions] += weight if value & (1 << 63) else -weight
            norm = math.sqrt(sum(value * value for value in vector))
            if norm:
                vector = [value / norm for value in vector]
            vectors.append(vector)
        return vectors

    def _embed(self, texts: List[str]) -> List[List[float]]:
        """Encode texts using the configured backend and return dense vectors."""
        if not texts:
            raise ValueError('No texts provided for embedding')
        if self.backend in {'hash', 'lightweight', 'feature-hash'}:
            return self._hash_embed(texts)
        try:
            embeddings = self.model.encode(texts, normalize_embeddings=False, batch_size=32, show_progress_bar=False)
        except TypeError:
            embeddings = self.model.encode(texts)
        except Exception as exc:
            raise RuntimeError(f'Embedding failed: {exc}')
        import numpy as np
        from sklearn.preprocessing import normalize

        embeddings = np.array(embeddings, dtype=np.float32)
        if embeddings.ndim == 1:
            embeddings = embeddings.reshape(1, -1)
        if embeddings.ndim != 2 or embeddings.shape[0] != len(texts):
            raise RuntimeError('Embedding model returned an invalid number or shape of vectors')
        if not np.isfinite(embeddings).all():
            raise RuntimeError('Embedding model returned non-finite vector values')
        normalized = normalize(embeddings, norm='l2')
        if np.any(np.linalg.norm(normalized, axis=1) == 0):
            raise RuntimeError('Embedding model returned an empty vector')
        return normalized

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        """Convenience wrapper for document chunks.
        Returns a (len(texts), dim) array of normalized embeddings.
        """
        return self._embed(texts)

    def embed_query(self, text: str):
        """Convenience wrapper for embedding a single query string.
        Returns a normalized 1‑D vector list.
        """
        res = self._embed([text])[0]
        return res.tolist() if hasattr(res, 'tolist') else list(res)
