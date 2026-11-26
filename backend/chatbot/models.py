from django.db import models
from django.conf import settings

class Conversation(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='conversations',
        null=True,
        blank=True,
    )
    document_context_mode = models.CharField(
        max_length=16,
        default='none',
        choices=[
            ('none', 'No context'),
            ('single', 'Single document'),
            ('multiple', 'Multiple documents'),
            ('all', 'All documents'),
        ],
    )
    document_ids = models.JSONField(default=list, blank=True)

    def __str__(self):
        return f"Conversation {self.id}"

class Message(models.Model):
    conversation = models.ForeignKey(Conversation, related_name='messages', on_delete=models.CASCADE)
    role = models.CharField(max_length=10)  # 'user' or 'assistant'
    content = models.TextField()
    provider = models.CharField(max_length=32, blank=True)
    model = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.role.title()} @ {self.created_at}"
