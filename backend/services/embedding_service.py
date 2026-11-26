import os
from typing import List
import numpy as np
from sklearn.preprocessing import normalize

class EmbeddingService:
    """Lazy‑loading wrapper around a Sentence‑Transformer model.

    The BGE small model ``BAAI/bge-small-en-v1.5`` is used for both document and query embeddings.
    The model is loaded on first use so that Django start‑up does not require network access.
    """

    _model = None

    def __init__(self):
        self.model_name = os.getenv('EMBEDDING_MODEL', 'BAAI/bge-small-en-v1.5')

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

    def _embed(self, texts: List[str]) -> np.ndarray:
        """Encode a list of texts and return a 2‑D NumPy array (n_samples, dim)."""
        if not texts:
            raise ValueError('No texts provided for embedding')
        try:
            embeddings = self.model.encode(texts, normalize_embeddings=False, batch_size=32, show_progress_bar=False)
        except TypeError:
            embeddings = self.model.encode(texts)
        except Exception as exc:
            raise RuntimeError(f'Embedding failed: {exc}')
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

    def embed_documents(self, texts: List[str]) -> np.ndarray:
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
