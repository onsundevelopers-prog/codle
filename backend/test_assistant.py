"""Assistant endpoint tests against a local OpenAI-compatible stub.

The stub returns safe and malicious change paths so the test can prove that
path validation happens in the API, not only in the desktop app.
"""

from __future__ import annotations

import json
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TMP = tempfile.mkdtemp()
TOKEN = "c" * 64
PROJECT = os.path.join(TMP, "project")
os.makedirs(os.path.join(PROJECT, "src"), exist_ok=True)


class Stub(BaseHTTPRequestHandler):
    def log_message(self, *args):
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
            self._send({"object": "list", "data": [{"id": "stub-model", "object": "model"}]})
        else:
            self.send_error(404)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            prompt = raw.decode("utf-8", "replace")
        except Exception:
            prompt = ""
        if "INVALID_JSON" in prompt:
            content = "this is not json"
        elif "MALICIOUS_PATHS" in prompt:
            content = json.dumps(
                {
                    "answer": "I returned unsafe and safe paths.",
                    "changes": [
                        {"path": "../escape.ts", "content": "x", "summary": "escape"},
                        {"path": "/etc/passwd", "content": "x", "summary": "absolute"},
                        {"path": r"C:\Windows\x.ts", "content": "x", "summary": "drive"},
                        {"path": "src/ok.tsx", "content": "export const ok = 1;\n", "summary": "safe"},
                    ],
                }
            )
        else:
            content = json.dumps(
                {
                    "answer": "Change the greeting and keep the component shape.",
                    "changes": [
                        {
                            "path": "src/App.tsx",
                            "content": "export default function App() { return <h1>Hi</h1>; }\n",
                            "summary": "Update the greeting",
                        }
                    ],
                }
            )
        self._send(
            {
                "id": "chatcmpl-test",
                "object": "chat.completion",
                "created": 0,
                "model": "stub-model",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": content},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
            }
        )


server = ThreadingHTTPServer(("127.0.0.1", 0), Stub)
threading.Thread(target=server.serve_forever, daemon=True).start()
port = server.server_address[1]

os.environ["CODLE_DB_PATH"] = os.path.join(TMP, "test.db")
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-not-production"
os.environ["CODLE_ALLOW_DEV_ANALYZE"] = "false"
os.environ["CODLE_LOCAL_MODE"] = "true"
os.environ["CODLE_LOCAL_TOKEN"] = TOKEN
os.environ["CODLE_LOCAL_AI_ENABLED"] = "true"
os.environ["CODLE_LOCAL_AI_BASE_URL"] = f"http://127.0.0.1:{port}/v1"
os.environ["CODLE_LOCAL_AI_MODEL"] = "stub-model"
os.environ.pop("CODLE_GEMINI_API_KEY", None)
os.environ.pop("CODLE_OPENAI_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app import ai_provider  # noqa: E402
from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)
auth = {"Authorization": f"Bearer {TOKEN}"}
failures: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"PASS {name}")
    else:
        failures.append(name)
        print(f"FAIL {name} {detail}")


def request(**overrides):
    body = {
        "task": "fix",
        "file_path": "src/App.tsx",
        "language": "typescriptreact",
        "content": "export default function App() { return <h1>Hello</h1>; }\n",
        "project_root": PROJECT,
        "instruction": "Fix the component.",
        "selection": "",
        "diagnostics": [
            {"line": 1, "severity": "critical", "title": "Broken JSX", "message": "Missing tag"}
        ],
        "project_summary": "React + TypeScript",
    }
    body.update(overrides)
    return body


missing = client.post("/api/v1/assistant", json=request())
check("assistant token required", missing.status_code == 401, missing.text)

tested = client.post("/api/v1/ai/test-local", headers=auth)
check("desktop provider test", tested.status_code == 200 and tested.json()["ok"] is True, tested.text)

ok = client.post("/api/v1/assistant", headers=auth, json=request())
check("assistant answers", ok.status_code == 200, ok.text)
body = ok.json() if ok.status_code == 200 else {}
check("answer present", bool(body.get("answer")), str(body)[:300])
check("provider named", body.get("provider") == "local", str(body.get("provider")))
check("one change", len(body.get("changes", [])) == 1, str(body.get("changes"))[:300])
check(
    "relative path",
    body.get("changes", [{}])[0].get("path") == "src/App.tsx",
    str(body.get("changes")),
)

explained = client.post(
    "/api/v1/assistant", headers=auth, json=request(task="explain", instruction="EXPLAIN")
)
check("explain succeeds", explained.status_code == 200, explained.text)
check(
    "explain returns no changes",
    explained.status_code == 200 and explained.json()["changes"] == [],
    explained.text,
)

unsafe = client.post(
    "/api/v1/assistant",
    headers=auth,
    json=request(instruction="MALICIOUS_PATHS"),
)
check("unsafe call succeeds", unsafe.status_code == 200, unsafe.text)
paths = [c["path"] for c in unsafe.json().get("changes", [])] if unsafe.status_code == 200 else []
check("only safe path survives", paths == ["src/ok.tsx"], str(paths))

invalid = client.post(
    "/api/v1/assistant", headers=auth, json=request(instruction="INVALID_JSON")
)
check("invalid model json rejected", invalid.status_code == 502, invalid.text)

# No configured provider: clear the local switch and any server keys.
original_enabled = settings.local_ai_enabled
original_gemini = settings.gemini_api_key
original_openai = settings.openai_api_key
try:
    settings.local_ai_enabled = False
    settings.gemini_api_key = ""
    settings.openai_api_key = ""
    ai_provider._local_cache = None
    no_provider = client.post("/api/v1/assistant", headers=auth, json=request())
    check("missing provider reports 503", no_provider.status_code == 503, no_provider.text)
finally:
    settings.local_ai_enabled = original_enabled
    settings.gemini_api_key = original_gemini
    settings.openai_api_key = original_openai
    ai_provider._local_cache = None

server.shutdown()
print("ALL ASSISTANT TESTS PASSED" if not failures else f"FAILURES: {failures}")
raise SystemExit(0 if not failures else 1)
