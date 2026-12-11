"""Symmetric encryption for secrets stored in the database.

The GitHub token and per-user AI keys are encrypted with a key derived from
CODLE_SECRET_KEY. Rotating that secret makes stored secrets unreadable, so a
rotation needs a re-encryption plan.
"""

from __future__ import annotations

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings


class SecretError(Exception):
    """A stored secret cannot be decrypted."""


def _fernet() -> Fernet:
    key = base64.urlsafe_b64encode(
        hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
    )
    return Fernet(key)


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode("utf-8")).decode("ascii")


def decrypt_secret(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError) as exc:
        raise SecretError("The stored secret cannot be read.") from exc
