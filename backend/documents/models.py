from django.db import models
from django.conf import settings

class Document(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('processing', 'Processing'),
        ('ready', 'Ready'),
        ('error', 'Error'),
    ]

    title = models.CharField(max_length=255)
    original_filename = models.CharField(max_length=255)
    stored_filename = models.CharField(max_length=255)
    file_path = models.CharField(max_length=1024)
    file_size = models.PositiveBigIntegerField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    total_pages = models.PositiveIntegerField(null=True, blank=True)
    total_chunks = models.PositiveIntegerField(null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    indexed_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(null=True, blank=True)
    file_hash = models.CharField(max_length=64, blank=True, db_index=True)
    author = models.CharField(max_length=255, blank=True)
    language = models.CharField(max_length=32, blank=True)
    structure = models.JSONField(default=dict, blank=True)
    # New ownership field – nullable for legacy records, will be made non‑null after migration
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='documents',
        null=True,
        blank=True,
    )

    def __str__(self):
        return self.title


class DocumentChunk(models.Model):
    """Durable searchable text for a document page/chunk."""

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='chunks')
    page = models.PositiveIntegerField()
    chunk_index = models.PositiveIntegerField()
    text = models.TextField()
    embedding = models.JSONField(default=list)

    class Meta:
        ordering = ('document_id', 'page', 'chunk_index')
        constraints = [
            models.UniqueConstraint(
                fields=('document', 'page', 'chunk_index'),
                name='unique_document_page_chunk',
            ),
        ]

    def __str__(self):
        return f'{self.document_id}:p{self.page}:c{self.chunk_index}'
