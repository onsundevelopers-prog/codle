"""Smoke test: analyze endpoint returns verified fixes and caches repeats."""

import time

import httpx

CODE = (
    "import requests\n"
    "def load(url, user_input):\n"
    "    data = requests.get(url, verify=False)\n"
    "    result = eval(user_input)\n"
    "    return result\n"
)

body = {"file_path": "t.py", "language": "python", "content": CODE}

t0 = time.perf_counter()
r1 = httpx.post("http://127.0.0.1:8000/api/v1/analyze", json=body, timeout=60)
t1 = time.perf_counter()
r2 = httpx.post("http://127.0.0.1:8000/api/v1/analyze", json=body, timeout=60)
t2 = time.perf_counter()

r1.raise_for_status()
issues = r1.json()["issues"]
print(f"first call:  {t1 - t0:.2f}s, {len(issues)} issues")
print(f"cached call: {t2 - t1:.3f}s")

import ast


def apply_like_extension(code: str, issue: dict) -> str:
    """Mirror the editor's Accept: AI fixes replace whole lines, rule fixes replace the span."""
    lines = code.split("\n")
    idx = issue["line"] - 1
    fix = issue["fix_code"]
    is_ai = issue["rule_id"].startswith("ai-")
    if is_ai or "\n" in fix:
        end_idx = (issue.get("end_line") or issue["line"]) - 1
        return "\n".join(lines[:idx] + fix.split("\n") + lines[end_idx + 1 :])
    line = lines[idx]
    col = issue.get("column") or 0
    end_col = issue.get("end_column") or len(line)
    lines[idx] = line[:col] + fix + line[end_col:]
    return "\n".join(lines)


for issue in issues:
    fix = issue.get("fix_code")
    print(f"- L{issue['line']} [{issue['severity']}] {issue['title']} ({issue['rule_id']})")
    if fix and fix.strip():
        patched = apply_like_extension(CODE, issue)
        try:
            ast.parse(patched)
            print("    fix applies cleanly (valid syntax)")
        except SyntaxError as exc:
            print(f"    BROKEN FIX WOULD SHIP: {exc}")
            raise SystemExit(1)

assert (t2 - t1) < 0.5, "cache did not make the repeat call fast"
print("e2e: all good")
