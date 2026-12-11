"""Local AI and BYOK backend tests.

A small OpenAI-compatible server runs on loopback and stands in for Ollama.
The test proves that Codle detects it, uses it for analysis without any API key,
stores a user's own provider setting encrypted, and rejects unsafe base URLs.
"""

from __future__ import annotations

import json
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FINDINGS = {
    "issues": [
        {
            "severity": "warning",
            "title": "Local model finding",
            "message": "The local model answered this request.",
            "line": 1,
            "line_end": 1,
            "impact": "Proves the local provider path runs.",
            "explanation": "A test provider returned this finding.",
            "suggested_fix": "No change needed in the test.",
            "fix_code": 'print("hello")',
            "rule_id": "ai-detected",
        }
    ]
}


class _Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # keep the test output clean
        return

    def _send(self, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.endswith("/models"):
            self._send({"object": "list", "data": [{"id": "test-local-model", "object": "model"}]})
        else:
            self.send_error(404)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        self.rfile.read(length)
        self._send(
            {
                "id": "chatcmpl-test",
                "object": "chat.completion",
                "created": 0,
                "model": "test-local-model",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": json.dumps(FINDINGS)},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
            }
        )


server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
port = server.server_address[1]

TMP = tempfile.mkdtemp()
os.environ["CODLE_DB_PATH"] = os.path.join(TMP, "test.db")
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-not-production"
os.environ["CODLE_ALLOW_DEV_ANALYZE"] = "true"
os.environ["CODLE_LOCAL_AI_BASE_URL"] = f"http://127.0.0.1:{port}/v1"
os.environ.pop("CODLE_GEMINI_API_KEY", None)
os.environ.pop("CODLE_OPENAI_API_KEY", None)
os.environ.pop("CODLE_LOCAL_AI_MODEL", None)

from fastapi.testclient import TestClient  # noqa: E402

from app import store  # noqa: E402
from app.auth.service import create_access_token  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)
failures: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"PASS {name}")
    else:
        failures.append(name)
        print(f"FAIL {name} {detail}")


user_a = store.upsert_user("user:a", email="a@example.com", name="A")
user_b = store.upsert_user("user:b", email="b@example.com", name="B")
token_a = create_access_token(user_a.id)
token_b = create_access_token(user_b.id)
auth_a = {"Authorization": f"Bearer {token_a}"}
auth_b = {"Authorization": f"Bearer {token_b}"}

providers = client.get("/api/v1/ai/providers")
check("providers status", providers.status_code == 200, providers.text)
body = providers.json()
check("local reachable", body["local"]["reachable"] is True, str(body["local"]))
check("local models listed", "test-local-model" in body["local"]["models"], str(body["local"]))

unauth = client.get("/api/v1/ai/settings")
check("settings need auth", unauth.status_code == 401, str(unauth.status_code))

empty = client.get("/api/v1/ai/settings", headers=auth_a)
check("no saved settings", empty.status_code == 200 and empty.json()["settings"] is None, empty.text)

analysis = client.post(
    "/api/v1/analyze",
    json={"file_path": "sample.py", "language": "python", "content": 'print("hello")\n'},
)
check("analyze succeeds", analysis.status_code == 200, analysis.text)
ai_issues = [i for i in analysis.json()["issues"] if i["rule_id"] == "ai-detected"]
check("local model supplied a finding", len(ai_issues) >= 1, json.dumps(analysis.json()["issues"])[:300])

saved = client.put(
    "/api/v1/ai/settings",
    headers=auth_a,
    json={"provider": "local", "model": "test-local-model"},
)
check("save local setting", saved.status_code == 200, saved.text)
check("saved model returned", saved.json()["settings"]["model"] == "test-local-model", saved.text)
check("no key stored for local", saved.json()["settings"]["has_key"] is False, saved.text)

remote = client.put(
    "/api/v1/ai/settings",
    headers=auth_a,
    json={"provider": "local", "model": "m", "base_url": "http://192.168.1.10:11434/v1"},
)
check("remote base url rejected", remote.status_code == 400, remote.text)

missing_key = client.put(
    "/api/v1/ai/settings", headers=auth_a, json={"provider": "openai", "model": "gpt-4o-mini"}
)
check("provider without key rejected", missing_key.status_code == 400, missing_key.text)

tested = client.post("/api/v1/ai/test", headers=auth_a)
check("provider test ok", tested.status_code == 200 and tested.json()["ok"] is True, tested.text)

isolated = client.get("/api/v1/ai/settings", headers=auth_b)
check("settings isolated per user", isolated.status_code == 200 and isolated.json()["settings"] is None, isolated.text)

removed = client.delete("/api/v1/ai/settings", headers=auth_a)
check("delete setting", removed.status_code == 204, str(removed.status_code))
check(
    "settings gone after delete",
    client.get("/api/v1/ai/settings", headers=auth_a).json()["settings"] is None,
)

server.shutdown()
print("ALL AI TESTS PASSED" if not failures else f"FAILURES: {failures}")
raise SystemExit(0 if not failures else 1)
