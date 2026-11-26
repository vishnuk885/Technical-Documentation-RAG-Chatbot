import os
import re
from typing import List, Dict

class ChunkingService:
    """Split text into overlapping word chunks.

    Parameters are read from environment variables so they can be tuned without code changes.
    ``CHUNK_SIZE`` – target number of words per chunk (default 700).
    ``CHUNK_OVERLAP`` – number of words that overlap between consecutive chunks (default 120).
    """

    def __init__(self):
        self.chunk_size = int(os.getenv('CHUNK_SIZE', '700'))
        self.overlap = int(os.getenv('CHUNK_OVERLAP', '120'))
        if self.overlap >= self.chunk_size:
            raise ValueError('Chunk overlap must be smaller than chunk size')

    def _tokenize(self, text: str) -> List[str]:
        """Very light‑weight tokenisation – split on whitespace.
        This is an approximation; BGE works reasonably well with word tokens.
        """
        # Collapse multiple whitespace chars to a single space and split
        return re.split(r"\s+", text.strip())

    def chunk_text(self, text: str, page_number: int) -> List[Dict]:
        """Return a list of chunk dictionaries for a single page.

        Each dict contains:
        - ``id`` – deterministic identifier ``{page}_{index}``
        - ``page`` – the originating page number (1‑based)
        - ``index`` – sequential index of the chunk on that page (0‑based)
        - ``text`` – the chunk text
        """
        words = self._tokenize(text)
        if not words:
            return []
        chunks = []
        start = 0
        idx = 0
        while start < len(words):
            end = min(start + self.chunk_size, len(words))
            chunk_words = words[start:end]
            chunk_text = " ".join(chunk_words)
            chunks.append({
                "id": f"p{page_number}_c{idx}",
                "page": page_number,
                "index": idx,
                "text": chunk_text,
            })
            # Advance start by (chunk_size - overlap) to create the next overlapping chunk
            if end == len(words):
                break  # reached the end – avoid infinite loop
            start += self.chunk_size - self.overlap
            idx += 1
        return chunks
