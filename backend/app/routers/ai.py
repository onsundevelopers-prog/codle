"""AI provider settings: local models, own API keys and connection tests."""

from __future__ import annotations

import re

from fastapi import APIRouter, Depends, Header, HTTPException, Request

from app import store
from app.ai_provider import (
    HOSTED_LOCAL_MESSAGE,
    PROVIDERS,
    AIConfig,
    list_local_models,
    local_ai_supported,
    provider_status,
    resolve_ai,
    test_config,
    validate_local_base_url,
)
from app.config import settings
from app.crypto import encrypt_secret
from app.local_auth import LOCAL_USER_ID, resolve_request_user
from app.models import AISettingsRequest, UserProfile
from app.rate_limit import check_ai_test_limits
from app.routers.auth import get_current_user

router = APIRouter(prefix="/ai", tags=["ai"])

# Model ids are short and simple: gpt-4o-mini, gemini-flash-lite-latest,
# llama3.2:3b, org/model. Reject control characters and spaces.
_MODEL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,119}$")


def _clean_model(value: str) -> str:
    model = value.strip()
    if model and not _MODEL_RE.match(model):
        raise HTTPException(
            status_code=400,
            detail="The model name contains characters that are not allowed.",
        )
    return model


def _public_settings(user_id: str) -> dict | None:
    row = store.get_ai_settings(user_id)
    if not row:
        return None
    return {
        "provider": row["provider"],
        "model": row["model"],
        "base_url": row["base_url"],
        "has_key": bool(row["key_encrypted"]),
        "updated_at": row["updated_at"],
    }


@router.get("/providers")
async def providers() -> dict:
    """Public status: which providers the server can offer and what is local.

    No key, token or account detail is returned here.
    """
    return await provider_status(None)


@router.get("/settings")
async def get_settings(user: UserProfile = Depends(get_current_user)) -> dict:
    return {"settings": _public_settings(user.id)}


@router.put("/settings")
async def save_settings(
    body: AISettingsRequest,
    user: UserProfile = Depends(get_current_user),
) -> dict:
    if body.provider not in PROVIDERS:
        raise HTTPException(status_code=400, detail="Unknown AI provider.")

    existing = store.get_ai_settings(user.id) or {}
    model = _clean_model(body.model)
    base_url = ""
    key_encrypted = ""
    api_key = (body.api_key or "").strip()

    if body.provider == "local":
        if not local_ai_supported():
            raise HTTPException(status_code=400, detail=HOSTED_LOCAL_MESSAGE)
        try:
            base_url = validate_local_base_url(body.base_url)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if not model:
            models = await list_local_models(base_url)
            if not models:
                raise HTTPException(
                    status_code=400,
                    detail="No local model answered. Start Ollama, then try again.",
                )
            model = models[0]
    else:
        if not api_key and not (existing.get("provider") == body.provider and existing.get("key_encrypted")):
            raise HTTPException(status_code=400, detail="An API key is required for this provider.")
        key_encrypted = encrypt_secret(api_key) if api_key else str(existing["key_encrypted"])
        if not model:
            model = settings.gemini_model if body.provider == "gemini" else settings.openai_model

    store.save_ai_settings(
        user.id,
        provider=body.provider,
        model=model,
        base_url=base_url,
        key_encrypted=key_encrypted,
    )
    return {"settings": _public_settings(user.id)}


@router.delete("/settings", status_code=204)
async def delete_settings(user: UserProfile = Depends(get_current_user)) -> None:
    store.delete_ai_settings(user.id)
    return None


@router.post("/test-local")
async def test_local_provider(
    request: Request,
    authorization: str = Header(default=""),
) -> dict:
    """Connection test for the desktop app. Local token only."""
    user = resolve_request_user(authorization)
    if user.id != LOCAL_USER_ID:
        raise HTTPException(status_code=403, detail="This test is only available to the desktop app.")
    check_ai_test_limits(request, user.id)
    cfg = await resolve_ai(None)
    if cfg is None:
        return {"ok": False, "provider": "", "model": "", "error": "No AI provider is configured."}
    ok, error = await test_config(cfg)
    return {"ok": ok, "provider": cfg.provider, "model": cfg.model, "error": error}


@router.post("/test")
async def test_settings(
    request: Request,
    body: AISettingsRequest | None = None,
    user: UserProfile = Depends(get_current_user),
) -> dict:
    """Test a provider: a candidate from the form, else the saved setting."""
    # This endpoint spends the user's (or the server's) provider quota, so it
    # has its own small budget. Check it before any provider work.
    check_ai_test_limits(request, user.id)
    cfg: AIConfig | None = None
    if body is not None:
        key = (body.api_key or "").strip()
        if not key and body.provider in ("gemini", "openai"):
            saved = store.get_ai_settings(user.id)
            if saved and saved["provider"] == body.provider and saved["key_encrypted"]:
                from app.crypto import decrypt_secret

                key = decrypt_secret(str(saved["key_encrypted"]))
        if body.provider == "local":
            if not local_ai_supported():
                raise HTTPException(status_code=400, detail=HOSTED_LOCAL_MESSAGE)
            try:
                base = validate_local_base_url(body.base_url)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            model = _clean_model(body.model)
            if not model:
                models = await list_local_models(base)
                model = models[0] if models else ""
            if not model:
                return {"ok": False, "provider": "local", "model": "", "error": "No local model answered."}
            cfg = AIConfig("local", model, "", base, "user")
        else:
            model = _clean_model(body.model) or (
                settings.gemini_model if body.provider == "gemini" else settings.openai_model
            )
            cfg = AIConfig(body.provider, model, key, "", "user")
    else:
        cfg = await resolve_ai(user.id)

    if cfg is None:
        raise HTTPException(status_code=400, detail="No AI provider is configured.")

    ok, error = await test_config(cfg)
    return {"ok": ok, "provider": cfg.provider, "model": cfg.model, "error": error}
