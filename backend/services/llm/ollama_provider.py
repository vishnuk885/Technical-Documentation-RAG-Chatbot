import os
import json
import time
import requests
from typing import Dict, Any

class OllamaProvider:
    """Fallback LLM provider using a local Ollama server.

    Configuration via environment variables:
    - OLLAMA_BASE_URL (default http://localhost:11434)
    - OLLAMA_MODEL (default llama3.2:3b)
    - OLLAMA_TIMEOUT (seconds, default 120)
    - OLLAMA_MAX_TOKENS (default 192)
    - OLLAMA_KEEP_ALIVE (default 30m)
    """

    def __init__(self):
        self.base_url = os.getenv('OLLAMA_BASE_URL', 'http://localhost:11434')
        self.model = os.getenv('OLLAMA_MODEL', 'llama3.2:3b')
        self.timeout = int(os.getenv('OLLAMA_TIMEOUT', '120'))
        self.max_tokens = int(os.getenv('OLLAMA_MAX_TOKENS', '192'))
        self.keep_alive = os.getenv('OLLAMA_KEEP_ALIVE', '30m')
        # No health check here – we only contact the server when we need to generate.

    def _post(self, endpoint: str, payload: Dict) -> Dict:
        url = f"{self.base_url.rstrip('/')}/{endpoint.lstrip('/')}"
        try:
            resp = requests.post(url, json=payload, timeout=self.timeout)
            resp.raise_for_status()
            return resp.json()
        except requests.exceptions.RequestException as exc:
            raise RuntimeError(f'Ollama request failed: {exc}')

    def generate(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        """Generate a completion using Ollama's Chat API.

        Returns a dict with keys ``answer``, ``provider`` and optional ``elapsed_seconds``.
        """
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        payload = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "keep_alive": self.keep_alive,
            "options": {"temperature": 0.0, "num_predict": self.max_tokens},
        }
        start = time.time()
        response = self._post('/api/chat', payload)
        elapsed = time.time() - start
        # Streaming is disabled, so the complete answer is in ``message.content``.
        answer = response.get('message', {}).get('content', '').strip()
        if not answer:
            raise RuntimeError('Ollama returned empty answer')
        return {
            'answer': answer,
            'provider': 'ollama',
            'model': response.get('model') or self.model,
            'elapsed_seconds': elapsed,
        }
