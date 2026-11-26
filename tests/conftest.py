import os
import pytest
from django.conf import settings

# Prevent huggingface from hanging on retries in offline/sandbox environments
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['TRANSFORMERS_OFFLINE'] = '1'

@pytest.fixture(autouse=True)
def preserve_debug():
    settings.DEBUG = True
