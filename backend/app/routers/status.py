"""Public setup status.

Booleans only. This endpoint never returns a key, a connection string, an
origin, a URL or an account detail, so it is safe to open without a session.
A broken deployment should explain itself here and on the login page.
"""

from __future__ import annotations

import asyncio
import os

from fastapi import APIRouter

from app import db, store
from app.ai_provider import provider_status
from app.config import settings

router = APIRouter(prefix="/status", tags=["status"])

_SECRET_PLACEHOLDER = "dev-secret-change-me"
_MIN_SECRET_LENGTH = 32

# The login page gives up after 8 seconds. A hung database (a dead pooler, a
# wrong port) would hold a plain ping until psycopg stops after about 20
# seconds, and the page would say "the API did not answer" instead of naming
# the missing setting. This limit keeps the answer quick.
DB_CHECK_TIMEOUT_SECONDS = 3.0


def _secret_key_ok() -> bool:
    key = settings.secret_key or ""
    return key != _SECRET_PLACEHOLDER and len(key) >= _MIN_SECRET_LENGTH


def _ping_quietly() -> bool:
    """Ping from a worker thread. A late failure stays in that thread."""
    try:
        store.ping()
        return True
    except Exception:
        return False


async def _database_reachable() -> bool:
    """Ping with a hard limit, so a hung database cannot stall this page."""
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(_ping_quietly), timeout=DB_CHECK_TIMEOUT_SECONDS
        )
    except Exception:
        # Timeout, cancellation or a broken thread: all mean "no answer".
        return False


@router.get("")
async def status() -> dict:
    """Report what is configured and what still blocks sign-in."""
    # A local SQLite file counts only off a host: a serverless function cannot
    # keep one, so a hosted deployment without a PostgreSQL URL has no database
    # at all, and the issue must say "not set" instead of "does not answer".
    hosted = settings.is_production or bool(os.environ.get("VERCEL"))
    postgres = db.is_postgres()
    database_configured = postgres or not hosted
    # Do not touch the database when it is not configured: there is nothing to
    # learn, and a hosted function must not wait on a local file it cannot use.
    database_reachable = (
        await _database_reachable() if database_configured else False
    )

    secret_ok = _secret_key_ok()
    github_configured = bool(
        settings.github_client_id.strip() and settings.github_client_secret.strip()
    )

    ai = await provider_status(None)
    server_keys = {
        str(provider["id"]): bool(provider.get("server_configured"))
        for provider in ai.get("providers", [])
    }
    local_reachable = bool(ai.get("local", {}).get("reachable"))

    issues: list[str] = []
    if not database_configured:
        issues.append(
            "CODLE_DATABASE_URL is not set. Add the PostgreSQL connection string."
        )
    elif not database_reachable:
        issues.append(
            "The database does not answer. Check CODLE_DATABASE_URL, its port and sslmode."
        )
    if not secret_ok:
        issues.append(
            "CODLE_SECRET_KEY is missing, too short (32+ characters) or still the default."
        )
    if not github_configured:
        issues.append(
            "CODLE_GITHUB_CLIENT_ID and CODLE_GITHUB_CLIENT_SECRET are not set. GitHub sign-in cannot start."
        )

    return {
        "service": "codle",
        "database": {
            "configured": database_configured,
            "reachable": database_reachable,
            "kind": db.database_label() if database_configured else "none",
        },
        "session": {"secret_key_ok": secret_ok},
        "github": {"configured": github_configured},
        "ai": {
            "any_available": any(server_keys.values()) or local_reachable,
            "gemini": server_keys.get("gemini", False),
            "openai": server_keys.get("openai", False),
            "local": local_reachable,
            "user_keys_supported": True,
        },
        "sign_in_ready": secret_ok and database_reachable and github_configured,
        "issues": issues,
    }
