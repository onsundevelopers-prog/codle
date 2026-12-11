"""Choose the AI provider for a request.

Order:
1. the setting the user saved (their own API key, or a local model);
2. a server-side Gemini or OpenAI key, when configured;
3. a local OpenAI-compatible server on this machine (Ollama by default).

Rules-only analysis never needs any provider. When no provider answers, the
caller gets ``None`` and must report no AI findings instead of a fake success.
"""

from __future__ import annotations

import ipaddress
import logging
import os
import re
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import httpx

from app import store
from app.config import settings
from app.crypto import SecretError, decrypt_secret

logger = logging.getLogger(__name__)

PROVIDERS = ("gemini", "openai", "local")
LABELS = {
    "gemini": "Google Gemini",
    "openai": "OpenAI",
    "local": "Local model (Ollama or compatible)",
}
DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:11434/v1"
_LOCAL_CACHE_TTL = 30.0
_local_cache: tuple[float, str, list[str]] | None = None

# Every provider call must finish well inside a Vercel function budget.
CONNECT_TIMEOUT = 5.0
READ_TIMEOUT = 20.0
# A plain number is accepted by both httpx and the OpenAI SDK (some SDK builds
# reject an httpx.Timeout instance). It bounds the whole call.
OPENAI_TIMEOUT = READ_TIMEOUT

HOSTED_LOCAL_MESSAGE = (
    "Local AI runs only in the Codle desktop app or a self-hosted Codle API. "
    "This hosted server cannot reach a model on your computer. "
    "Add your own Gemini or OpenAI key instead."
)

# Query values, bearer tokens and api-key headers that must never reach a log
# line or an API response. Gemini used to pass ?key=..., so an httpx error text
# could contain a live key.
_QUERY_SECRET = re.compile(r"([?&](?:key|api_key|apikey|access_token|token)=)[^&\s\"']+", re.IGNORECASE)
_BEARER = re.compile(r"(Bearer\s+)[A-Za-z0-9._~+/=-]+", re.IGNORECASE)
_HEADER_SECRET = re.compile(
    r"((?:x-goog-api-key|authorization)['\"]?\s*[:=]\s*['\"]?)[^'\"\s,}]+",
    re.IGNORECASE,
)


def redact_secrets(text: object, *extra: str) -> str:
    """Remove API keys and bearer tokens from text that may be logged or shown."""
    cleaned = str(text or "").strip()
    for secret in extra:
        if secret and len(secret) >= 6:
            cleaned = cleaned.replace(secret, "[redacted]")
    cleaned = _QUERY_SECRET.sub(r"\1[redacted]", cleaned)
    cleaned = _BEARER.sub(r"\1[redacted]", cleaned)
    cleaned = _HEADER_SECRET.sub(r"\1[redacted]", cleaned)
    return " ".join(cleaned.split())[:300]


def hosted_deployment() -> bool:
    """True when the API runs on Vercel, where loopback is not the user's machine."""
    return bool(os.getenv("VERCEL"))


def local_ai_supported() -> bool:
    """A loopback model server is usable only when the API shares the machine."""
    return not hosted_deployment()


def gemini_url(model: str) -> str:
    """Gemini endpoint without the key in the query string."""
    return (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )


def gemini_headers(api_key: str) -> dict[str, str]:
    """Send the key as a header so no error text can echo it in a URL."""
    return {"x-goog-api-key": api_key, "Content-Type": "application/json"}


def openai_client(cfg: "AIConfig"):
    """OpenAI-compatible client with a bounded timeout and no retry storm."""
    from openai import AsyncOpenAI

    kwargs: dict[str, Any] = {
        "api_key": cfg.api_key or "local",
        "timeout": OPENAI_TIMEOUT,
        "max_retries": 0,
    }
    if cfg.provider == "local" or cfg.base_url:
        kwargs["base_url"] = cfg.base_url or local_base_url()
    return AsyncOpenAI(**kwargs)


def describe_provider_error(exc: Exception, *extra_secrets: str) -> str:
    """Turn a provider failure into a short, useful, secret-free message."""
    status = None
    response = getattr(exc, "response", None)
    if response is not None:
        status = getattr(response, "status_code", None)
    if status is None:
        status = getattr(exc, "status_code", None)

    if isinstance(exc, (httpx.TimeoutException, TimeoutError)):
        return "The provider did not answer in time. Try again or pick another model."
    if isinstance(exc, (httpx.ConnectError, httpx.NetworkError)):
        return "The server could not reach the provider. Check the base URL and the network."
    if status == 401 or status == 403:
        return "The provider rejected the API key. Check the key and its permissions."
    if status == 404:
        return "The provider does not know that model. Check the model name."
    if status == 429:
        return "The provider is rate limiting or the quota is used up. Try again later."
    if status == 400:
        return "The provider rejected the request. Check the model name and the key."
    if status is not None and status >= 500:
        return "The provider had a server error. Try again later."

    detail = redact_secrets(exc, *extra_secrets)
    if not detail:
        return f"The provider call failed ({type(exc).__name__})."
    return detail


@dataclass(frozen=True)
class AIConfig:
    provider: str
    model: str
    api_key: str = ""
    base_url: str = ""
    source: str = "server"  # "user" | "server" | "local"

    @property
    def cache_tag(self) -> str:
        return f"{self.provider}:{self.model}:{self.source}"


def local_base_url() -> str:
    return (settings.local_ai_base_url or DEFAULT_LOCAL_BASE_URL).rstrip("/")


def is_loopback_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    host = (parsed.hostname or "").lower()
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def validate_local_base_url(url: str) -> str:
    """Reject remote hosts unless the operator explicitly allows them.

    The server fetches this URL, so a remote value would be a request-forgery
    path into the internal network. Loopback is the normal Ollama case.
    """
    cleaned = url.strip().rstrip("/")
    if not cleaned:
        return local_base_url()
    if not is_loopback_url(cleaned) and not settings.allow_remote_local_ai:
        raise ValueError(
            "Local AI base URL must be a loopback address (127.0.0.1 or localhost)."
        )
    return cleaned


async def list_local_models(base_url: str | None = None, timeout: float = 1.5) -> list[str]:
    """Return model ids from an OpenAI-compatible /models endpoint, or []."""
    global _local_cache
    if not local_ai_supported():
        return []
    base = (base_url or local_base_url()).rstrip("/")
    now = time.monotonic()
    if _local_cache and _local_cache[1] == base and now - _local_cache[0] < _LOCAL_CACHE_TTL:
        return _local_cache[2]
    models: list[str] = []
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(f"{base}/models")
            response.raise_for_status()
            data = response.json()
    except Exception:
        data = {}
    for item in data.get("data") or []:
        if isinstance(item, dict) and item.get("id"):
            models.append(str(item["id"]))
    for item in data.get("models") or []:
        if isinstance(item, dict):
            name = item.get("name") or item.get("model")
            if name and str(name) not in models:
                models.append(str(name))
    _local_cache = (now, base, models)
    return models


def _saved_config(row: dict[str, Any]) -> AIConfig | None:
    provider = str(row.get("provider") or "")
    if provider not in PROVIDERS:
        return None
    key = ""
    if row.get("key_encrypted"):
        try:
            key = decrypt_secret(str(row["key_encrypted"]))
        except SecretError:
            return None
    if provider in ("gemini", "openai") and not key:
        return None
    if provider == "local":
        # A loopback model on this host is unreachable from the hosted API.
        # Do not fall back to a cloud key: the user chose a local model.
        if not local_ai_supported():
            return None
        model = str(row.get("model") or settings.local_ai_model or "")
        base = str(row.get("base_url") or local_base_url())
        if not model:
            return None
        return AIConfig("local", model, "", base, "user")
    default_model = settings.gemini_model if provider == "gemini" else settings.openai_model
    return AIConfig(provider, str(row.get("model") or default_model), key, "", "user")


async def resolve_ai(user_id: str | None) -> AIConfig | None:
    if user_id:
        row = store.get_ai_settings(user_id)
        if row:
            saved = _saved_config(row)
            if saved:
                return saved
    if settings.gemini_api_key:
        return AIConfig("gemini", settings.gemini_model, settings.gemini_api_key)
    if settings.openai_api_key:
        return AIConfig("openai", settings.openai_model, settings.openai_api_key)
    if settings.local_ai_enabled:
        models = await list_local_models()
        if models:
            model = settings.local_ai_model or models[0]
            return AIConfig("local", model, "", local_base_url(), "local")
    return None


async def provider_status(user_id: str | None) -> dict[str, Any]:
    """Non-secret provider report for the settings screen."""
    saved = store.get_ai_settings(user_id) if user_id else None
    saved_provider = str(saved["provider"]) if saved else ""
    supported = local_ai_supported()
    local_models = await list_local_models() if supported else []
    providers = []
    for provider in PROVIDERS:
        configured = False
        available = True
        reason = ""
        if provider == "gemini":
            configured = bool(settings.gemini_api_key)
        elif provider == "openai":
            configured = bool(settings.openai_api_key)
        elif provider == "local":
            configured = bool(local_models)
            available = supported
            reason = "" if supported else HOSTED_LOCAL_MESSAGE
        providers.append(
            {
                "id": provider,
                "label": LABELS[provider],
                "requires_key": provider != "local",
                "server_configured": configured,
                "selected": saved_provider == provider,
                "available": available,
                "unavailable_reason": reason,
            }
        )
    return {
        "providers": providers,
        "hosted": hosted_deployment(),
        "local": {
            "base_url": local_base_url(),
            "reachable": bool(local_models),
            "models": local_models,
            "available": supported,
            "reason": "" if supported else HOSTED_LOCAL_MESSAGE,
        },
    }


async def test_config(cfg: AIConfig) -> tuple[bool, str]:
    """Send one tiny request and report whether the provider answered."""
    if cfg.provider == "local" and not local_ai_supported():
        return False, HOSTED_LOCAL_MESSAGE
    try:
        if cfg.provider == "gemini":
            body = {"contents": [{"parts": [{"text": "Reply with the word ok."}]}]}
            async with httpx.AsyncClient(timeout=READ_TIMEOUT) as client:
                response = await client.post(
                    gemini_url(cfg.model), json=body, headers=gemini_headers(cfg.api_key)
                )
                response.raise_for_status()
            return True, ""

        client = openai_client(cfg)
        response = await client.chat.completions.create(
            model=cfg.model,
            messages=[{"role": "user", "content": "Reply with the word ok."}],
            max_tokens=8,
        )
        if not response.choices:
            return False, "The provider returned no answer."
        return True, ""
    except Exception as exc:
        message = describe_provider_error(exc, cfg.api_key)
        logger.warning(
            "AI connection test failed for %s/%s: %s",
            cfg.provider,
            cfg.model,
            message,
        )
        return False, message
