import os
from typing import Dict, Any
from urllib.parse import urlparse
from .groq_provider import GroqProvider
from .ollama_provider import OllamaProvider

class ProviderManager:
    """Selects an LLM provider: Groq primary, Ollama fallback.

    Providers are instantiated lazily. Groq is attempted first; if it raises any
    exception, Ollama is instantiated (if not already) and used.
    """

    def __init__(self):
        self._groq = None
        self._ollama = None
        self._groq_initialized = False
        self._ollama_initialized = False

    @property
    def groq(self) -> GroqProvider:
        if not self._groq_initialized:
            self._groq = GroqProvider()
            self._groq_initialized = True
        return self._groq

    @property
    def ollama(self) -> OllamaProvider:
        if not self._ollama_initialized:
            self._ollama = OllamaProvider()
            self._ollama_initialized = True
        return self._ollama

    @staticmethod
    def _ollama_is_configured() -> bool:
        """Do not treat localhost as an Ollama server from a hosted service."""
        if not os.getenv('RENDER'):
            return True
        base_url = os.getenv('OLLAMA_BASE_URL', '').strip()
        if not base_url:
            return False
        host = (urlparse(base_url).hostname or '').casefold()
        return host not in {'localhost', '127.0.0.1', '::1'}

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        mode: str = 'automatic',
        provider: str | None = None,
        model: str | None = None,
        fallback: bool = True,
    ) -> Dict[str, Any]:
        """Generate an answer using Groq, falling back to Ollama on failure.

        Returns the provider's structured response dict.
        """
        explicit_provider = provider if mode == 'manual' and provider in {'groq', 'ollama'} else None
        if explicit_provider == 'groq':
            if not os.getenv('GROQ_API_KEY'):
                raise RuntimeError('Groq is not configured. Add GROQ_API_KEY to the backend environment.')
            if model:
                self.groq.model = model
            try:
                return self.groq.generate(system_prompt, user_prompt)
            except Exception as exc:
                raise RuntimeError(f'Groq generation failed: {exc}') from exc
        if explicit_provider == 'ollama':
            if not self._ollama_is_configured():
                raise RuntimeError(
                    'Ollama is not reachable from the hosted backend. Configure OLLAMA_BASE_URL '
                    'with a reachable Ollama server, or use Groq by setting GROQ_API_KEY.'
                )
            if model:
                self.ollama.model = model
            try:
                return self.ollama.generate(system_prompt, user_prompt)
            except Exception as exc:
                raise RuntimeError(f'Ollama generation failed: {exc}') from exc

        groq_error = None
        ollama_error = None
        if os.getenv('GROQ_API_KEY'):
            try:
                if model and provider == 'groq':
                    self.groq.model = model
                return self.groq.generate(system_prompt, user_prompt)
            except Exception as exc:
                groq_error = exc
        ollama_configured = self._ollama_is_configured()
        if fallback and ollama_configured:
            try:
                if model and provider == 'ollama':
                    self.ollama.model = model
                return self.ollama.generate(system_prompt, user_prompt)
            except Exception as exc:
                ollama_error = exc
        if groq_error and ollama_error:
            raise RuntimeError(f'Groq failed and Ollama is unavailable: {groq_error}')
        if groq_error:
            suffix = 'Ollama fallback is not configured.' if not ollama_configured else 'Ollama fallback is disabled.'
            raise RuntimeError(f'Groq request failed. {suffix} Details: {groq_error}')
        if ollama_error:
            raise RuntimeError(f'Ollama request failed: {ollama_error}')
        raise RuntimeError(
            'No AI provider is configured. Add GROQ_API_KEY to the backend environment, '
            'or configure OLLAMA_BASE_URL to a reachable Ollama server.'
        )
