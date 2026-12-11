"""Production-mode boot test.

Starts PostgreSQL (throwaway), then runs the real uvicorn server with
``CODLE_ENV=production`` and ``VERCEL=1``, and checks the production contract:

* /health and /health/live
* a protected route rejects an anonymous request
* the hosted AI status does not pretend a local model is reachable
* CORS allows the configured origin and refuses another one
* an unauthenticated analyze request is rejected
* a production boot without CODLE_DATABASE_URL serves a setup page and no
  real route

Run from ``backend/``:
    ../backend/.venv/bin/python test_production_boot.py
"""

from __future__ import annotations

import os
import socket
import subprocess
import sys
import tempfile
import time

import httpx
import pgserver


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


PORT = _free_port()
BASE = f"http://127.0.0.1:{PORT}"
DATA = tempfile.mkdtemp(prefix="codle-prod-pg-")
server = pgserver.get_server(DATA, cleanup_mode="delete")

env = {
    **os.environ,
    "CODLE_ENV": "production",
    "CODLE_SECRET_KEY": "production-boot-test-secret-not-real",
    "CODLE_DATABASE_URL": server.get_uri(),
    "CODLE_CORS_ORIGINS": "https://codle.example",
    "CODLE_WEB_URL": "https://codle.example",
    "CODLE_GITHUB_CLIENT_ID": "test-client-id",
    "CODLE_GITHUB_CLIENT_SECRET": "test-client-secret",
    "CODLE_GITHUB_REDIRECT_URI": "https://codle.example/api/v1/github/callback",
    "CODLE_ALLOW_DEV_ANALYZE": "false",
    "VERCEL": "1",
}
env.pop("CODLE_DB_PATH", None)

proc = subprocess.Popen(
    [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        str(PORT),
    ],
    env=env,
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
)


def wait_ready(server_proc: subprocess.Popen, base: str, timeout: float = 45.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if server_proc.poll() is not None:
            output = server_proc.stdout.read() if server_proc.stdout else ""
            raise AssertionError(f"server exited early:\n{output[-2000:]}")
        try:
            if httpx.get(f"{base}/health/live", timeout=2).status_code == 200:
                return
        except httpx.HTTPError:
            pass
        time.sleep(0.5)
    raise AssertionError("server did not become ready")


try:
    wait_ready(proc, BASE)
    client = httpx.Client(base_url=BASE, timeout=15)

    health = client.get("/health")
    assert health.status_code == 200, health.text
    assert health.json()["database"] == "ok", health.text
    assert client.get("/health/live").status_code == 200
    print("PASS production health and liveness")

    assert client.get("/api/v1/github/scans").status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401
    analyze = client.post(
        "/api/v1/analyze",
        json={"file_path": "a.py", "language": "python", "content": "x = 1\n"},
    )
    assert analyze.status_code == 401, analyze.text
    print("PASS anonymous requests are rejected in production")

    providers = client.get("/api/v1/ai/providers").json()
    local = providers["local"]
    assert local.get("available") is False, providers
    assert not local.get("models"), providers
    print("PASS hosted AI status does not claim a local model")

    allowed = client.options(
        "/api/v1/github/scans",
        headers={
            "Origin": "https://codle.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.headers.get("access-control-allow-origin") == "https://codle.example"
    denied = client.options(
        "/api/v1/github/scans",
        headers={
            "Origin": "https://attacker.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert denied.headers.get("access-control-allow-origin") != "https://attacker.example"
    print("PASS CORS allows the configured origin only")

    start = client.get("/api/v1/github/start")
    assert start.status_code == 200, start.text
    assert start.json()["authorize_url"].startswith(
        "https://github.com/login/oauth/authorize"
    )
    # The fake client id above makes GitHub itself refuse the code request, so
    # the status is a real GitHub error. Only routing and auth are asserted.
    device = client.get("/api/v1/github/device/start")
    assert device.status_code not in (401, 404, 405), device.text
    if device.status_code != 200:
        body = device.json()
        assert device.status_code == 502, (device.status_code, body)
        assert body.get("detail") and body["detail"] != "Internal Server Error", body
    print(f"PASS GitHub sign-in endpoints answer in production config ({device.status_code})")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()

# A production boot without a database URL must not serve real routes, and
# must not fall back to SQLite. It serves a read-only setup page so the reason
# is visible instead of an empty function error.
missing_env = {**env, "CODLE_DATABASE_URL": ""}
PORT2 = _free_port()
BASE2 = f"http://127.0.0.1:{PORT2}"
setup_proc = subprocess.Popen(
    [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        str(PORT2),
    ],
    env=missing_env,
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
)

try:
    wait_ready(setup_proc, BASE2)
    setup_client = httpx.Client(base_url=BASE2, timeout=20)
    assert setup_client.get("/health").status_code == 503
    assert setup_client.get("/health/live").status_code == 200

    setup_status = setup_client.get("/api/v1/status")
    assert setup_status.status_code == 200, setup_status.text
    body = setup_status.json()
    assert body["sign_in_ready"] is False, body
    assert any("CODLE_DATABASE_URL" in issue for issue in body["issues"]), body

    blocked = setup_client.get("/api/v1/github/scans")
    assert blocked.status_code == 503, blocked.text
    assert "not configured" in blocked.json()["detail"], blocked.text
    blocked_analyze = setup_client.post(
        "/api/v1/analyze",
        json={"file_path": "a.py", "language": "python", "content": "x = 1\n"},
    )
    assert blocked_analyze.status_code == 503, blocked_analyze.text
    print("PASS production without a database serves a setup page, not real routes")
finally:
    setup_proc.terminate()
    try:
        setup_proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        setup_proc.kill()

print("ALL PRODUCTION BOOT TESTS PASSED")
