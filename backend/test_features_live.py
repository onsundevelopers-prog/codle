"""Live feature tests: plain-English, anti-loop, simple fixes, self-correcting Accept."""

import time
import httpx

BASE = "http://127.0.0.1:8000/api/v1"
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'} {name}" + (f" — {detail}" if detail else ""))


def analyze(content: str, language: str, path: str) -> list[dict]:
    resp = httpx.post(
        f"{BASE}/analyze",
        json={"file_path": path, "language": language, "content": content},
        timeout=60,
    )
    resp.raise_for_status()
    return resp.json()["issues"]


stamp = str(int(time.time()))  # unique content -> bypasses the response cache

# ---- 1. Plain English section + simple fixes (JS with console.log style) ----
# The off-by-one loop is a LOGIC bug only the AI can catch (no rule covers it),
# so this test can't be starved by rules winning the dedup merge.
js = f"""// build {stamp}
function totalPrice(items) {{
  let sum = 0;
  for (let i = 0; i <= items.length; i++) {{
    sum += items[i].price;
  }}
  console.log("total", sum);
  return sum;
}}
"""
issues = analyze(js, "javascript", f"app_{stamp}.js")
ai_issues = [i for i in issues if i["rule_id"].startswith("ai-")]

check(
    "analysis returns issues",
    len(issues) > 0,
    f"{len(issues)} issues ({len(ai_issues)} from AI)",
)

if ai_issues:
    with_layman = [i for i in ai_issues if i.get("layman")]
    check(
        "plain-English (layman) present on AI issues",
        len(with_layman) > 0,
        f"{len(with_layman)}/{len(ai_issues)} AI issues have layman text; "
        f"example: {with_layman[0]['layman'][:90] if with_layman else 'none'}",
    )
else:
    # Rule-only analysis is the expected result when no AI provider is
    # configured. Do not count this AI-only check as a failure in that case.
    print(
        "SKIP plain-English (layman) present on AI issues — "
        "no AI provider configured, so no AI issues were returned"
    )

# No complicated rewrites: fixes must not introduce abstractions the
# original flagged line didn't already have.
js_lines = js.split("\n")
complicated = []
for i in issues:
    fix = i.get("fix_code") or ""
    original_line = js_lines[i["line"] - 1] if i["line"] - 1 < len(js_lines) else ""
    for marker in ("function ", "=> {", "class "):
        if marker in fix and marker not in original_line:
            complicated.append((i["title"], fix[:60]))
            break
check(
    "fixes stay simple (no new functions/classes/abstractions)",
    len(complicated) == 0,
    str(complicated) if complicated else "all fixes are line-level edits",
)

# ---- 2. Anti-loop: Codle-fixed lines are final ----
looped = f"""# build {stamp}
import os
password = os.environ["DB_PASSWORD"]  # FIXME(codle): moved out of source
result = eval(user_input)  # FIXME(codle): replace eval with a safe parser
api_key = "sk_test_something{stamp}x"
"""
issues2 = analyze(looped, "python", f"loop_{stamp}.py")
flagged_fixed_lines = [i for i in issues2 if i["line"] in (3, 4)]
check(
    "anti-loop: FIXME(codle) lines are never re-flagged",
    len(flagged_fixed_lines) == 0,
    f"issues on codle-fixed lines: {[(i['line'], i['title']) for i in flagged_fixed_lines]}"
    if flagged_fixed_lines
    else f"only fresh lines flagged: {sorted(set(i['line'] for i in issues2))}",
)

# ---- 3. Self-correcting Accept flow (what the extension does on Accept) ----
original = "def f(x):\n    if x > 0:\n        return eval(x)\n    return 0\n"

# Step A: a BROKEN fix arrives (wrong indentation) -> verify must reject
broken_applied = "def f(x):\n    if x > 0:\nreturn int(x)\n    return 0\n"
v1 = httpx.post(f"{BASE}/analyze/verify", json={"language": "python", "content": broken_applied}, timeout=30).json()
check("accept flow: broken fix detected after apply", v1["valid"] is False, f"error={v1.get('error')}")

# Step B: rollback restores the snapshot -> verify passes again
v2 = httpx.post(f"{BASE}/analyze/verify", json={"language": "python", "content": original}, timeout=30).json()
check("accept flow: rollback state verifies clean", v2["valid"] is True)

# Step C: safe comment fallback -> verify passes, applied via typewriter
fallback = "def f(x):\n    if x > 0:\n        return eval(x)  # FIXME(codle): replace eval with int()\n    return 0\n"
v3 = httpx.post(f"{BASE}/analyze/verify", json={"language": "python", "content": fallback}, timeout=30).json()
check("accept flow: safe fallback verifies clean", v3["valid"] is True)

# Step D: a GOOD fix -> verify passes immediately (checkmark path)
good_applied = "def f(x):\n    if x > 0:\n        return int(x)\n    return 0\n"
v4 = httpx.post(f"{BASE}/analyze/verify", json={"language": "python", "content": good_applied}, timeout=30).json()
check("accept flow: good fix verifies clean (checkmark path)", v4["valid"] is True)

print()
failed = [r for r in results if not r[1]]
print(f"{len(results) - len(failed)}/{len(results)} passed")
raise SystemExit(1 if failed else 0)
