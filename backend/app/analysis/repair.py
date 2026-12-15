"""Auto-repair: when an Accept would break the file, generate a real working fix.

Unlike the comment fallback, this can add missing imports, define missing
variables (e.g. DB config), and rewrite the broken block — then verifies the
patched file before returning anything.
"""

from __future__ import annotations

import json

import httpx

from app.ai_provider import AIConfig, gemini_headers, gemini_url, openai_client
from app.analysis.fix_sanitize import sanitize_fix_code
from app.analysis.fix_verify import apply_fix, verify_content, verify_fix
from app.config import settings

REPAIR_PROMPT = """You are Codle's emergency repair engine. A previous fix broke the user's file.
Return ONLY JSON:
{{
  "line": <1-based start line of the ORIGINAL file block to replace>,
  "line_end": <1-based end line inclusive>,
  "fix_code": "<complete working replacement for that block>"
}}

Rules:
- Fix the REAL problem (missing variable, missing import, wrong DB/config, bad syntax) — do NOT only fix indentation.
- You MAY add new code: imports, constant definitions, env lookups (os.environ / process.env), small helpers on nearby lines.
- Keep the rest of the file unchanged. Prefer the smallest change that makes the file valid and safe.
- Match the file's existing style (console.log stays console.log, same quotes).
- fix_code must be valid {language}. No markdown fences. Preserve indentation of the first replaced line.
- Never invent fake secrets — use env vars / placeholders like os.environ["DATABASE_URL"].
- If you cannot produce a safe fix, return {{"line": {line}, "line_end": {line}, "fix_code": null}}.
"""


async def repair_broken_fix(
    *,
    content: str,
    language: str,
    line: int,
    line_end: int | None,
    title: str,
    message: str,
    failed_fix: str,
    error: str,
    ai: AIConfig | None = None,
) -> tuple[str, int, int] | None:
    """Return (fix_code, start_line, end_line) that verifies clean, or None."""
    if ai is None:
        if settings.gemini_api_key:
            ai = AIConfig("gemini", settings.gemini_model, settings.gemini_api_key)
        elif settings.openai_api_key:
            ai = AIConfig("openai", settings.openai_model, settings.openai_api_key)
        else:
            return None
    if ai.provider in ("gemini", "openai") and not ai.api_key:
        return None

    end = line_end or line
    lines = content.split("\n")
    # Give the model surrounding context so it can add imports / define vars
    ctx_start = max(1, line - 12)
    ctx_end = min(len(lines), end + 12)
    snippet = "\n".join(
        f"{i}|{lines[i - 1]}" for i in range(ctx_start, ctx_end + 1)
    )

    prompt = (
        REPAIR_PROMPT.format(language=language, line=line)
        + f"\nLanguage: {language}\nIssue: {title} — {message}\n"
        f"Failed fix error: {error}\nFailed fix was:\n```\n{failed_fix}\n```\n"
        f"File snippet (line|code), lines {ctx_start}–{ctx_end}:\n{snippet}\n"
    )

    try:
        if ai.provider == "gemini":
            data = await _gemini_json(ai, prompt)
        else:
            data = await _openai_json(ai, prompt)
    except Exception:
        return None

    if not isinstance(data, dict):
        return None
    raw_fix = data.get("fix_code")
    if not isinstance(raw_fix, str) or not raw_fix.strip():
        return None

    try:
        start = max(1, int(data.get("line", line)))
        stop = max(start, int(data.get("line_end", start)))
    except (TypeError, ValueError):
        start, stop = line, end
    stop = min(stop, start + 14)

    original = lines[start - 1] if start - 1 < len(lines) else " "
    safe = sanitize_fix_code(raw_fix, original_line=original, language=language)
    if not safe:
        return None
    if not verify_fix(content, start, safe, language, line_end_1based=stop):
        return None

    patched = apply_fix(content, start, safe, stop)
    valid, _ = verify_content(patched, language)
    if not valid:
        return None
    return safe, start, stop


async def _gemini_json(cfg: AIConfig, prompt: str) -> dict:
    url = gemini_url(cfg.model)
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
            "maxOutputTokens": 1200,
        },
    }
    async with httpx.AsyncClient(timeout=18) as client:
        resp = await client.post(url, json=body, headers=gemini_headers(cfg.api_key))
        resp.raise_for_status()
        payload = resp.json()
    text = payload["candidates"][0]["content"]["parts"][0]["text"]
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[-1]
        if text.endswith("```"):
            text = text[:-3]
    return json.loads(text)


async def _openai_json(cfg: AIConfig, prompt: str) -> dict:
    client = openai_client(cfg)
    request: dict = {
        "model": cfg.model,
        "messages": [
            {"role": "system", "content": "Return only valid JSON."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.1,
        "max_tokens": 1200,
    }
    if cfg.provider != "local":
        request["response_format"] = {"type": "json_object"}
    response = await client.chat.completions.create(**request)
    return json.loads(response.choices[0].message.content or "{}")
