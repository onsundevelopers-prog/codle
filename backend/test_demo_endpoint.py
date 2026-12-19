"""Public browser-demo endpoint tests.

The demo runs rules only, needs no token, and must reject oversized input and
stop after the hourly per-IP limit. Run this file as its own process because
the settings object reads the environment at import time.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

TMP = tempfile.mkdtemp()
os.environ["CODLE_DB_PATH"] = os.path.join(TMP, "test.db")
os.environ["CODLE_ENV"] = "development"
os.environ["CODLE_SECRET_KEY"] = "test-secret-for-codle-not-production"
os.environ["CODLE_ALLOW_DEV_ANALYZE"] = "false"
os.environ["CODLE_LOCAL_MODE"] = "false"
os.environ["CODLE_LOCAL_TOKEN"] = ""
os.environ["CODLE_LOCAL_AI_ENABLED"] = "false"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)
failures: list[str] = []
SAMPLE = (Path(__file__).parent.parent / "samples" / "buggy_example.py").read_text(
    encoding="utf-8"
)
DEMO = "/api/v1/analyze/demo"


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"PASS {name}")
    else:
        failures.append(name)
        print(f"FAIL {name} {detail}")


# No Authorization header: the demo must work for a visitor with no account.
response = client.post(DEMO, json={"language": "python", "content": SAMPLE})
check("demo needs no sign-in", response.status_code == 200, response.text)
if response.status_code == 200:
    issues = response.json()["issues"]
    rules = {issue["rule_id"] for issue in issues}
    check("demo returns rule-backed findings", len(issues) == 6, str(len(issues)))
    check(
        "demo finds secrets and SQL injection",
        {"secret-hardcoded", "sql-injection"} <= rules,
        str(rules),
    )
    secret = next((i for i in issues if i["rule_id"] == "secret-hardcoded"), None)
    check(
        "demo findings include a fix preview and location",
        bool(secret and secret.get("fix_code") and secret.get("line") == 3),
        str(secret),
    )

bad_language = client.post(DEMO, json={"language": "cobol", "content": "DISPLAY 'HI'."})
check(
    "unsupported language is rejected",
    bad_language.status_code == 422
    and "supports Python" in bad_language.json().get("detail", ""),
    bad_language.text,
)

too_many_lines = client.post(
    DEMO, json={"language": "python", "content": "x = 1\n" * 501}
)
check(
    "over 500 lines is rejected",
    too_many_lines.status_code == 422
    and "500 lines" in too_many_lines.json().get("detail", ""),
    too_many_lines.text,
)

too_long = client.post(DEMO, json={"language": "python", "content": "x" * 20_001})
check(
    "over 20,000 characters is rejected",
    too_long.status_code == 422
    and "20,000 characters" in too_long.json().get("detail", ""),
    too_long.text,
)

empty = client.post(DEMO, json={"language": "python", "content": ""})
check("empty snippet is rejected", empty.status_code == 422, empty.text)

# The valid sample above used one slot. Keep checking until the hourly limit
# stops the requests. Rules-only calls are cheap, so this stays fast.
limited = None
for _ in range(70):
    attempt = client.post(DEMO, json={"language": "json", "content": "{}"})
    if attempt.status_code == 429:
        limited = attempt
        break
    if attempt.status_code != 200:
        failures.append("rate limit loop")
        print(f"FAIL rate limit loop {attempt.status_code} {attempt.text}")
        break
check(
    "demo stops at the hourly limit",
    limited is not None
    and "Demo limit reached" in limited.json().get("detail", "")
    and limited.headers.get("retry-after") == "60",
    limited.text if limited is not None else "no 429",
)

print("ALL DEMO ENDPOINT TESTS PASSED" if not failures else f"FAILURES: {failures}")
raise SystemExit(0 if not failures else 1)
