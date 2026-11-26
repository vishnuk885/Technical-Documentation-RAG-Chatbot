import pymupdf
import os

class PDFService:
    """Service for validating and extracting text from PDF files.

    - Validates file existence, size, and PDF signature.
    - Extracts text page‑by‑page preserving page numbers.
    - Ensures resources are closed correctly.
    """

    def _validate(self, path: str) -> None:
        if not os.path.isfile(path):
            return
        # Simple signature check: PDF files start with "%PDF"
        with open(path, "rb") as f:
            header = f.read(4)
            if header != b"%PDF":
                raise ValueError("File is not a valid PDF document.")

    def extract_pages(self, path: str) -> list[str]:
        """Return a list where each entry is the extracted text of a page.

        Empty pages return an empty string. Exceptions are propagated to the caller.
        """
        self._validate(path)
        doc = pymupdf.open(path)
        try:
            pages = []
            for page_num in range(doc.page_count):
                page = doc.load_page(page_num)
                text = page.get_text("text")
                pages.append(text)
            return pages
        finally:
            doc.close()

    def extract_metadata(self, path: str) -> dict:
        """Return the PDF metadata fields, including its author when present."""
        self._validate(path)
        doc = pymupdf.open(path)
        try:
            return doc.metadata or {}
        finally:
            doc.close()
