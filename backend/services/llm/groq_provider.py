import os
import time
from typing import Dict, Any
from groq import Groq
from groq import GroqError

class GroqProvider:
    """Primary LLM provider using the Groq API.

    Reads configuration from environment:
    - GROQ_API_KEY
    - GROQ_MODEL
    - GROQ_TIMEOUT (seconds, default 30)
    """

    def __init__(self):
        self.api_key = os.getenv('GROQ_API_KEY')
        self.model = os.getenv('GROQ_MODEL', 'openai/gpt-oss-20b')
        self.timeout = int(os.getenv('GROQ_TIMEOUT', '30'))
        if not self.api_key:
            raise RuntimeError('GROQ_API_KEY not set in environment')
        self.client = Groq(api_key=self.api_key)

    def generate(self, system_prompt: str, user_prompt: str) -> Dict[str, Any]:
        """Send a chat request to Groq and return a structured response.

        The response contains:
        - ``answer``: generated text
        - ``provider``: "groq"
        - ``usage``: optional usage dict if present
        """
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        try:
            start = time.time()
            completion = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.0,
                max_tokens=1024,
                timeout=self.timeout,
            )
            elapsed = time.time() - start
            answer = completion.choices[0].message.content.strip()
            usage = getattr(completion, 'usage', None)
            return {
                'answer': answer,
                'provider': 'groq',
                'model': getattr(completion, 'model', None) or self.model,
                'usage': usage,
                'elapsed_seconds': elapsed,
            }
        except GroqError as exc:
            # Convert any Groq‑specific error into a generic RuntimeError
            raise RuntimeError(f'Groq API error: {exc}')
        except Exception as exc:
            raise RuntimeError(f'Unexpected error calling Groq: {exc}')
