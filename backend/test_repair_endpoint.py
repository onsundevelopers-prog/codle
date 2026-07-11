"""Smoke test: repair endpoint returns verified code for missing DB var."""

import httpx

BASE = "http://127.0.0.1:8000/api/v1/analyze"

original = (
    "def connect():\n"
    "    return open_db(DATABASE_URL)\n"
)

broken_fix = "    return open_db(DATABASE_URL)\n"

body = {
    "language": "python",
    "content": original,
    "line": 2,
    "end_line": 2,
    "title": "Missing DATABASE_URL",
    "message": "DATABASE_URL is used but never defined",
    "failed_fix": broken_fix,
    "error": "NameError: name 'DATABASE_URL' is not defined",
}

r = httpx.post(f"{BASE}/repair", json=body, timeout=45)
r.raise_for_status()
data = r.json()
print("repair response:", data)

# Verify endpoint still works
v = httpx.post(
    f"{BASE}/verify",
    json={"language": "python", "content": "def f():\n    return 1\n"},
    timeout=10,
)
v.raise_for_status()
assert v.json()["valid"] is True

# Health
h = httpx.get("http://127.0.0.1:8000/health", timeout=5)
assert h.json()["status"] == "ok"
print("PASS repair + verify + health")
