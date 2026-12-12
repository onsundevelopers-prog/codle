"""Public setup status.

Checks that the endpoint answers without a session, reports configuration as
booleans, names the blocking variables, and never echoes a key.

Run from ``backend/``:
    ../backend/.venv/bin/python test_status_backend.py
"""

from __future__ import annotations

import os
import tempfile
import time

os.environ.setdefault("CODLE_DB_PATH", os.path.join(tempfile.mkdtemp(), "codle.db"))
os.environ.setdefault("CODLE_ENV", "development")
os.environ.setdefault("CODLE_SECRET_KEY", "status-test-secret-long-enough-for-hs256")

from fastapi.testclient import TestClient  # noqa: E402

from app import store  # noqa: E402
from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import status as status_router  # noqa: E402

client = TestClient(app)


def fetch() -> dict:
    response = client.get("/api/v1/status")
    assert response.status_code == 200, response.text
    return response.json()


body = fetch()
assert body["service"] == "codle"
assert body["database"]["reachable"] is True, body
assert body["session"]["secret_key_ok"] is True, body
assert body["ai"]["user_keys_supported"] is True
assert body["sign_in_ready"] is True, body
assert body["issues"] == [], body
print("PASS status is public, ready and reports booleans")

# Without GitHub credentials the page must learn why sign-in cannot start.
settings.github_client_id = ""
settings.github_client_secret = ""
body = fetch()
assert body["github"]["configured"] is False, body
assert body["sign_in_ready"] is False, body
assert any("CODLE_GITHUB_CLIENT_ID" in issue for issue in body["issues"]), body
print("PASS missing GitHub credentials block sign-in with a named issue")

# A configured key must never appear in the response, not even a prefix.
settings.github_client_id = "Ov23liSTATUSMARKER000"
settings.github_client_secret = "STATUS-SECRET-MARKER-000"
response = client.get("/api/v1/status")
assert response.status_code == 200
assert "STATUS-SECRET-MARKER-000" not in response.text
assert "Ov23liSTATUSMARKER000" not in response.text
assert response.json()["github"]["configured"] is True
print("PASS configured values are never echoed")

# A database outage is reported, not thrown.
original_ping = store.ping


def broken_ping() -> None:
    raise RuntimeError("database is down")


store.ping = broken_ping
try:
    body = fetch()
finally:
    store.ping = original_ping
assert body["database"]["reachable"] is False, body
assert body["sign_in_ready"] is False, body
assert any("does not answer" in issue for issue in body["issues"]), body
print("PASS database outage is reported with HTTP 200")

# A hung database must not hold the page: the check has a hard limit, so the
# login page gets the real issue instead of "the API did not answer".
original_ping = store.ping
original_timeout = status_router.DB_CHECK_TIMEOUT_SECONDS


def hanging_ping() -> None:
    time.sleep(2.0)


store.ping = hanging_ping
status_router.DB_CHECK_TIMEOUT_SECONDS = 0.3
try:
    # A live client session keeps its event loop open, so the timer measures
    # the response and not the shutdown wait for the still-hanging thread.
    with TestClient(app) as hanging_client:
        started = time.monotonic()
        response = hanging_client.get("/api/v1/status")
        elapsed = time.monotonic() - started
finally:
    store.ping = original_ping
    status_router.DB_CHECK_TIMEOUT_SECONDS = original_timeout
assert response.status_code == 200, response.text
body = response.json()
assert elapsed < 1.5, f"status waited {elapsed:.1f}s for a hanging database"
assert body["database"]["reachable"] is False, body
assert body["sign_in_ready"] is False, body
assert any("does not answer" in issue for issue in body["issues"]), body
print(f"PASS hanging database is capped ({elapsed:.2f}s) and named as the issue")

# On a host without a PostgreSQL URL there is no database, not a dead SQLite.
os.environ["VERCEL"] = "1"
try:
    body = fetch()
finally:
    os.environ.pop("VERCEL")
assert body["database"]["configured"] is False, body
assert body["database"]["kind"] == "none", body
assert any("CODLE_DATABASE_URL is not set" in issue for issue in body["issues"]), body
print("PASS hosted deployment without a database URL says it is not set")

# A weak secret blocks sign-in.
settings.secret_key = "short"
body = fetch()
assert body["session"]["secret_key_ok"] is False, body
assert body["sign_in_ready"] is False, body
print("PASS weak secret blocks sign-in")

print("ALL STATUS TESTS PASSED")
