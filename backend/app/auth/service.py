"""JWT auth helpers."""

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from jose import JWTError, jwt

from app.config import settings
from app.models import UserProfile

ALGORITHM = "HS256"
TOKEN_EXPIRE_DAYS = 30

# In-memory user store for MVP (replace with PostgreSQL)
_users: dict[str, UserProfile] = {}


def create_access_token(user_id: str) -> str:
    expire = datetime.now(UTC) + timedelta(days=TOKEN_EXPIRE_DAYS)
    payload = {"sub": user_id, "exp": expire}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_token(token: str) -> str | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        return payload.get("sub")
    except JWTError:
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
        if settings.google_client_id and data.get("aud") != settings.google_client_id:
            return None
        return data


def get_or_create_user(google_data: dict[str, Any]) -> UserProfile:
    user_id = google_data["sub"]
    if user_id not in _users:
        _users[user_id] = UserProfile(
            id=user_id,
            email=google_data.get("email", ""),
            name=google_data.get("name", ""),
            picture=google_data.get("picture"),
        )
    return _users[user_id]


def get_user(user_id: str) -> UserProfile | None:
    return _users.get(user_id)
