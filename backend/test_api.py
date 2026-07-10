"""Quick end-to-end smoke test against a running Codle backend."""

import json
from pathlib import Path

import httpx

SAMPLE = Path(__file__).parent.parent / "samples" / "buggy_example.py"

resp = httpx.get("http://localhost:8000/health")
print("health:", resp.json())

resp = httpx.post(
    "http://localhost:8000/api/v1/analyze",
    json={
        "file_path": str(SAMPLE),
        "language": "python",
        "content": SAMPLE.read_text(encoding="utf-8"),
    },
    timeout=30,
)
resp.raise_for_status()
data = resp.json()

print(f"\n{len(data['issues'])} issues found:\n")
for issue in data["issues"]:
    print(f"  [{issue['severity'].upper():11}] line {issue['line']:3} — {issue['title']}")
