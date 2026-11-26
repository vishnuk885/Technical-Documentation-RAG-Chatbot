from django.contrib import admin
from .models import Document

@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ('title', 'original_filename', 'status', 'uploaded_at', 'indexed_at')
    readonly_fields = ('uploaded_at', 'indexed_at')
    search_fields = ('title', 'original_filename')
