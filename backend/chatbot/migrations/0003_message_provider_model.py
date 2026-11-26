from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('chatbot', '0002_conversation_owner_context'),
    ]

    operations = [
        migrations.AddField(
            model_name='message',
            name='provider',
            field=models.CharField(blank=True, max_length=32),
        ),
        migrations.AddField(
            model_name='message',
            name='model',
            field=models.CharField(blank=True, max_length=255),
        ),
    ]
