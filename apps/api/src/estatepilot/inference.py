"""Local model boundary. Never log prompts, response bodies or embedding text."""

import logging
import time
from typing import Protocol
from urllib.parse import urlparse
from uuid import uuid4

import httpx
from pydantic import BaseModel, FiniteFloat, TypeAdapter, ValidationError

from estatepilot.db import Settings


class ModelSettings(Settings):
    ollama_base_url: str
    ollama_chat_model: str = ""
    ollama_embedding_model: str = ""
    ollama_timeout: int = 90
    ollama_qualification_model: str = ""
    ollama_context: int = 2048


class InferenceError(Exception):
    pass


class LLMProvider(Protocol):
    def generate[T: BaseModel](self, prompt: str, schema: type[T]) -> T: ...


class EmbeddingProvider(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class Ollama:
    def __init__(self, config: ModelSettings):
        self.config = config
        url = urlparse(config.ollama_base_url)
        if url.hostname not in {"localhost", "127.0.0.1", "::1", "ollama"} or url.scheme != "http":
            raise InferenceError("Expected local Ollama URL")

    def _post(self, path, model, **kwargs):
        if not model:
            raise InferenceError("Select a local model")
        started = time.monotonic()
        request_id = uuid4().hex
        try:
            with httpx.Client(
                transport=httpx.HTTPTransport(retries=1),
                trust_env=False,
                timeout=self.config.ollama_timeout,
            ) as client:
                response = client.post(
                    self.config.ollama_base_url.rstrip("/") + "/api/" + path,
                    json={"model": model, **kwargs},
                )
                response.raise_for_status()
                data = response.json()
                if not isinstance(data, dict):
                    raise InferenceError("Invalid model payload")
                return data
        except (httpx.HTTPError, ValueError) as exc:
            raise InferenceError("Local model unavailable") from exc
        finally:
            logging.getLogger("uvicorn.error").info(
                '{"event":"inference","request_id":"%s","op":"%s","ms":%d}',
                request_id,
                path,
                1000 * (time.monotonic() - started),
            )

    def generate[T: BaseModel](self, prompt: str, schema: type[T]) -> T:
        data = self._post(
            "generate",
            self.config.ollama_chat_model,
            prompt=prompt,
            format=schema.model_json_schema(),
            stream=False,
            options={"temperature": 0, "num_ctx": self.config.ollama_context, "num_predict": 384},
        )
        try:
            return schema.model_validate_json(data.get("response", ""))
        except ValidationError as exc:
            raise InferenceError("Invalid structured model output") from exc

    def embed(self, texts):
        data = self._post("embed", self.config.ollama_embedding_model, input=texts, truncate=False)
        try:
            vectors = TypeAdapter(list[list[FiniteFloat]]).validate_python(data.get("embeddings"))
            if (
                len(vectors) != len(texts)
                or not vectors
                or not vectors[0]
                or len({len(v) for v in vectors}) != 1
            ):
                raise ValueError
            return vectors
        except ValueError as exc:
            raise InferenceError("Invalid embedding response") from exc


def qualification_provider():
    config = ModelSettings()
    if config.ollama_qualification_model:
        config.ollama_chat_model = config.ollama_qualification_model
    return Ollama(config)


def provider():
    return Ollama(ModelSettings())
