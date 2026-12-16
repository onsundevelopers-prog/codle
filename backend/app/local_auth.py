"""Local-desktop authentication.

The desktop app starts the API on loopback with a random token. That token is
the only credential it needs: there is no browser session, no account and no
database user. Local mode is rejected in production by ``app.main``.
"""

from __future__ import annotations

import hmac

from fastapi import HTTPException

from app.auth.service import decode_token, get_user
from app.config import settings
from app.models import UserProfile

LOCAL_USER_ID = "codle-desktop"
_LOCAL_USER = UserProfile(
    id=LOCAL_USER_ID,
    email="desktop@codle.local",
    name="Codle Desktop",
    plan="pro",
)


def local_user(authorization: str) -> UserProfile | None:
    """Return the desktop user when the request carries the local token."""
    if not settings.local_mode or len(settings.local_token) < 32:
        return None
    expected = f"Bearer {settings.local_token}"
    if hmac.compare_digest(authorization or "", expected):
        return _LOCAL_USER
    return None


def resolve_request_user(authorization: str) -> UserProfile:
    """Resolve a desktop token, a web session, or the development bypass."""
    local = local_user(authorization)
    if local is not None:
        return local

    if not authorization.startswith("Bearer "):
        if settings.allow_dev_analyze and settings.env == "development":
            return UserProfile(id="dev", email="dev@codle.dev", name="Dev User")
        raise HTTPException(status_code=401, detail="Missing token")

    token = authorization[7:]
    user_id = decode_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = get_user(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user
