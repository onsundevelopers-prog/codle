"""Live smoke test for POST /api/v1/analyze/verify."""

import httpx

BASE = "http://127.0.0.1:8000/api/v1/analyze/verify"

good = httpx.post(BASE, json={"language": "python", "content": "def f():\n    return 1\n"})
bad = httpx.post(BASE, json={"language": "python", "content": "def f():\nreturn 1\n"})
good_js = httpx.post(BASE, json={"language": "javascript", "content": "function f() { return 1; }\n"})
bad_js = httpx.post(BASE, json={"language": "javascript", "content": "function f() { return 1;\n"})

for name, resp, expect in [
    ("python valid", good, True),
    ("python broken indent", bad, False),
    ("js valid", good_js, True),
    ("js unbalanced", bad_js, False),
]:
    resp.raise_for_status()
    data = resp.json()
    status = "PASS" if data["valid"] == expect else "FAIL"
    print(f"{status} {name}: {data}")
    assert data["valid"] == expect

print("verify endpoint: all good")
