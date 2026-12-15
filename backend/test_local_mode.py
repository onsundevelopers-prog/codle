"""Local desktop token tests.

The desktop app has no web session, so the API must accept a loopback token
and reject every other request. Run this file as its own process because the
settings object reads the environment at import time.
"""

from __future__ import annotations

import os
import tempfile

TMP = tempfile.mkdtemp()
TOKEN = "a" * 64
os.environ["CODLE_DB_PATH"] = os.path.join(TMP, "test.db")
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-not-production"
os.environ["CODLE_ALLOW_DEV_ANALYZE"] = "false"
os.environ["CODLE_LOCAL_MODE"] = "true"
os.environ["CODLE_LOCAL_TOKEN"] = TOKEN
os.environ["CODLE_LOCAL_AI_ENABLED"] = "false"
os.environ.pop("CODLE_GEMINI_API_KEY", None)
os.environ.pop("CODLE_OPENAI_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.main import SetupError, _check_production_config, app  # noqa: E402

client = TestClient(app)
failures: list[str] = []
auth = {"Authorization": f"Bearer {TOKEN}"}


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"PASS {name}")
    else:
        failures.append(name)
        print(f"FAIL {name} {detail}")


check("liveness", client.get("/health/live").status_code == 200)

missing = client.post(
    "/api/v1/analyze",
    json={"file_path": "a.py", "language": "python", "content": "print('x')\n"},
)
check("desktop token required", missing.status_code == 401, missing.text)

wrong = client.post(
    "/api/v1/analyze",
    headers={"Authorization": "Bearer " + "b" * 64},
    json={"file_path": "a.py", "language": "python", "content": "print('x')\n"},
)
check("wrong desktop token rejected", wrong.status_code == 401, wrong.text)

analysis = client.post(
    "/api/v1/analyze",
    headers=auth,
    json={"file_path": "a.py", "language": "python", "content": "print('x')\n"},
)
check("local analyze accepted", analysis.status_code == 200, analysis.text)

verified = client.post(
    "/api/v1/analyze/verify",
    headers=auth,
    json={"language": "python", "content": "print('x')\n"},
)
check("local verify accepted", verified.status_code == 200, verified.text)

# The production guard must refuse a desktop token even when every other
# production setting is valid.
original = {
    "env": settings.env,
    "local_mode": settings.local_mode,
    "local_token": settings.local_token,
    "secret_key": settings.secret_key,
    "cors_origins": settings.cors_origins,
    "database_url": settings.database_url,
    "github_client_id": settings.github_client_id,
    "github_client_secret": settings.github_client_secret,
    "web_url": settings.web_url,
    "github_redirect_uri": settings.github_redirect_uri,
}
try:
    settings.env = "production"
    settings.local_mode = True
    settings.local_token = TOKEN
    settings.secret_key = "x" * 40
    settings.cors_origins = "https://codle.example"
    settings.database_url = "postgresql://example"
    settings.github_client_id = "client"
    settings.github_client_secret = "secret"
    settings.web_url = "https://codle.example"
    settings.github_redirect_uri = "https://codle.example/api/v1/github/callback"
    try:
        _check_production_config()
        check("production refuses local mode", False, "no exception")
    except SetupError as exc:
        check("production refuses local mode", "CODLE_LOCAL_MODE" in str(exc), str(exc))
finally:
    for key, value in original.items():
        setattr(settings, key, value)

print("ALL LOCAL MODE TESTS PASSED" if not failures else f"FAILURES: {failures}")
raise SystemExit(0 if not failures else 1)
