"""Verify every detected issue ships with fix_code (Accept always available)."""

from pathlib import Path

import httpx

SAMPLES = Path(__file__).parent.parent / "samples"

for name, lang in [
    ("very_messy.py", "python"),
    ("very_messy.js", "javascript"),
    ("vibe_coded.js", "javascript"),
]:
    content = (SAMPLES / name).read_text(encoding="utf-8")
    r = httpx.post(
        "http://127.0.0.1:8000/api/v1/analyze",
        json={"file_path": name, "language": lang, "content": content},
        timeout=30,
    )
    issues = r.json()["issues"]
    missing = [i for i in issues if i["fix_code"] is None]
    print(f"{name}: {len(issues)} issues, {len(missing)} without fix_code")
    for i in issues:
        fix_preview = repr(i["fix_code"])[:70]
        print(f"   [{i['severity'][:4]}] L{i['line']:>3} {i['rule_id']:<22} fix={fix_preview}")
    print()
