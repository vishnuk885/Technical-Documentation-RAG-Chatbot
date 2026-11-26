import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('chatbot', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='conversation',
            name='owner',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='conversations', to=settings.AUTH_USER_MODEL),
        ),
        migrations.AddField(
            model_name='conversation',
            name='document_context_mode',
            field=models.CharField(choices=[('none', 'No context'), ('single', 'Single document'), ('multiple', 'Multiple documents'), ('all', 'All documents')], default='none', max_length=16),
        ),
        migrations.AddField(
            model_name='conversation',
            name='document_ids',
            field=models.JSONField(blank=True, default=list),
        ),
    ]
