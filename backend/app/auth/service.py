"""JWT auth helpers."""

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import jwt
from jwt import InvalidTokenError

from app import store
from app.config import settings
from app.models import UserProfile

ALGORITHM = "HS256"
TOKEN_EXPIRE_DAYS = 30


def create_access_token(user_id: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": user_id,
        "iat": now,
        "exp": now + timedelta(days=TOKEN_EXPIRE_DAYS),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_token(token: str) -> str | None:
    """Return the user id, or None for an invalid, expired or unsigned token.

    Only HS256 is accepted, and ``exp`` and ``sub`` are required, so a token
    with ``alg: none`` or no expiry can never authenticate a request.
    """
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[ALGORITHM],
            options={"require": ["exp", "sub"]},
        )
        subject = payload.get("sub")
        return subject if isinstance(subject, str) and subject else None
    except InvalidTokenError:
        return None


async def verify_google_token(id_token: str) -> dict[str, Any] | None:
    """Verify Google ID token via Google's tokeninfo endpoint."""
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
            timeout=10,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        # Require an audience match when a client id is configured. When it is
        # not configured, Google sign-in is disabled rather than accepting any
        # token for any app.
        if not settings.google_client_id:
            return None
        if data.get("aud") != settings.google_client_id:
            return None
        return data


def get_or_create_user(google_data: dict[str, Any]) -> UserProfile:
    return store.upsert_user(
        f"google:{google_data['sub']}",
        email=google_data.get("email", ""),
        name=google_data.get("name", ""),
        picture=google_data.get("picture"),
    )


def get_user(user_id: str) -> UserProfile | None:
    return store.get_user(user_id)
