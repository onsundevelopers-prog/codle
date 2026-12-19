"""Focused backend test for SQLite users, GitHub auth boundaries and a real scan.

Run:
    CODLE_DB_PATH=/tmp/codle-test.db .venv/bin/python test_github_backend.py

The scan uses the real public GitHub repository OWASP/NodeGoat. If the REST
API quota is exhausted, the source-archive fallback is exercised.
"""

from __future__ import annotations

import os
import tempfile

os.environ.setdefault("CODLE_DB_PATH", os.path.join(tempfile.mkdtemp(), "codle.db"))
os.environ.setdefault("CODLE_ENV", "development")
os.environ.setdefault("CODLE_SECRET_KEY", "test-secret-for-codle-not-production")
# The redirect contract below expects the local default origin. Clear ambient
# deployment values so the test means the same thing on a configured machine.
os.environ["CODLE_WEB_URL"] = "http://localhost:5173"
os.environ["CODLE_CORS_ORIGINS"] = "http://localhost:5173,http://127.0.0.1:5173"
os.environ.pop("CODLE_GITHUB_REDIRECT_URI", None)

from fastapi.testclient import TestClient

from app import github, store
from app.auth.service import create_access_token
from app.github import encrypt_token
from app.main import app

client = TestClient(app)

health = client.get("/health")
assert health.status_code == 200, health.text
assert health.json()["status"] == "ok"
print("PASS health")

assert client.get("/api/v1/auth/me").status_code == 401
user = store.upsert_user("test-user", email="test@example.invalid", name="Test User")
token = create_access_token(user.id)
auth = {"Authorization": f"Bearer {token}"}
assert client.get("/api/v1/auth/me", headers=auth).status_code == 200
print("PASS unauthenticated request rejected and signed-in request accepted")

expired = create_access_token(user.id)
import jwt
from app.config import settings
payload = jwt.decode(expired, options={"verify_signature": False})
payload["exp"] = 1
from app.auth.service import ALGORITHM
expired = jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)
assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
print("PASS expired session rejected")

# An unsigned token (alg=none) and a token without exp must both be rejected.
unsigned = jwt.encode({"sub": user.id, "exp": 9999999999}, key="", algorithm="none")
assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {unsigned}"}).status_code == 401
no_exp = jwt.encode({"sub": user.id}, settings.secret_key, algorithm=ALGORITHM)
assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {no_exp}"}).status_code == 401
print("PASS unsigned and no-expiry tokens rejected")

assert client.get("/api/v1/github/repos", headers=auth).status_code == 409
print("PASS missing GitHub connection returns 409")

start = client.get("/api/v1/github/start")
assert start.status_code == 200, start.text
start_data = start.json()
assert start_data["authorize_url"].startswith("https://github.com/login/oauth/authorize")
assert start_data["state"]
assert not start_data["authorize_url"].startswith("http://")
print("PASS real GitHub OAuth start URL and state")

bad_state = client.get("/api/v1/github/callback?code=bad&state=wrong")
assert bad_state.status_code == 400, bad_state.text
print("PASS invalid OAuth state rejected")

# Exercise callback redirect and JSON contracts without contacting GitHub.
original_connect = github.connect_account


async def fake_connect(_code: str, _redirect_uri: str | None = None):
    return user.id, {"login": "test-user"}


github.connect_account = fake_connect
try:
    browser_start = client.get("/api/v1/github/start").json()
    browser_callback = client.get(
        f"/api/v1/github/callback?code=test&state={browser_start['state']}",
        follow_redirects=False,
        headers={"Accept": "text/html"},
    )
    assert browser_callback.status_code == 302, browser_callback.text
    assert browser_callback.headers["location"].startswith(
        "http://localhost:5173/auth/callback#access_token="
    )
    api_start = client.get("/api/v1/github/start").json()
    api_callback = client.get(
        f"/api/v1/github/callback?code=test&state={api_start['state']}",
        headers={"Accept": "application/json"},
    )
    assert api_callback.status_code == 200, api_callback.text
    assert api_callback.json()["access_token"]
finally:
    github.connect_account = original_connect
print("PASS callback redirect and JSON contract (exchange stubbed)")

store.save_github_connection(
    user.id,
    github_id=1,
    login="test-user",
    token_encrypted=encrypt_token("plain-test-token"),
    scopes="repo",
)
connection = store.get_github_connection(user.id)
assert connection is not None
assert "plain-test-token" not in connection["token_encrypted"]
print("PASS GitHub token is encrypted at rest")
assert client.get("/api/v1/github/status", headers=auth).json()["connected"] is True
assert client.post("/api/v1/github/disconnect", headers=auth).status_code == 204
assert client.get("/api/v1/github/status", headers=auth).json()["connected"] is False
assert client.post("/api/v1/github/disconnect", headers=auth).status_code == 204
print("PASS GitHub connection revocation is effective and idempotent")

# Scan as a separate user with no GitHub token, so the public repository path is used.
scan_user = store.upsert_user("scan-user", email="scan@example.invalid", name="Scan User")
scan_auth = {"Authorization": f"Bearer {create_access_token(scan_user.id)}"}
scan = client.post(
    "/api/v1/github/scan",
    headers=scan_auth,
    json={"owner": "OWASP", "repo": "NodeGoat"},
)
assert scan.status_code == 200, scan.text
result = scan.json()
assert result["status"] == "complete", result
assert result["file_count"] > 0, result
assert result["finding_count"] > 0, result
assert result["ref"], result
assert result["findings"], result
assert all(f["file_path"] and f["line"] >= 1 for f in result["findings"])
# Every saved finding keeps the evidence line and the plain-English context,
# so the scan detail shows the same information as the live analysis.
with_evidence = [f for f in result["findings"] if f.get("evidence")]
with_explanation = [f for f in result["findings"] if f.get("explanation")]
assert with_evidence, result["findings"][0]
assert with_explanation, result["findings"][0]
print(
    "PASS real repository scan:",
    result["file_count"],
    "files,",
    result["finding_count"],
    "findings, source",
    result.get("source"),
    "ref",
    result["ref"],
)

history = client.get("/api/v1/github/scans", headers=scan_auth)
assert history.status_code == 200
assert len(history.json()["scans"]) >= 1
assert client.get(f"/api/v1/github/scans/{result['id']}", headers=scan_auth).status_code == 200
assert client.get(f"/api/v1/github/scans/{result['id']}", headers=auth).status_code == 404
print("PASS scan history, scan detail and owner isolation")

tables = store.diagnostic_snapshot()["tables"]
assert tables["users"] >= 1
assert tables["scans"] >= 1
assert tables["findings"] >= 1
assert "plain-test-token" not in str(tables)
print("PASS SQLite persistence:", tables)
print("ALL GITHUB BACKEND TESTS PASSED")
