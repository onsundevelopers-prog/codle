"""AI-powered analysis layer — user key, server key or a local model.

Large files are reviewed in parallel hotspot chunks so bugs past the old
8k-character window are still found. Normal (non-messy) code is reviewed
assertively for security and UI quality — empty results are the exception.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid

logger = logging.getLogger(__name__)

import httpx

from app.ai_provider import (
    AIConfig,
    describe_provider_error,
    gemini_headers,
    gemini_url,
    openai_client,
)
from app.analysis.chunks import Chunk, build_chunks
from app.analysis.fix_sanitize import line_at, sanitize_fix_code
from app.analysis.fix_verify import verify_fix
from app.config import settings
from app.models import CodeIssue, Severity

SYSTEM_PROMPT = """You are Codle, a senior code reviewer for real production apps — including \
"normal" looking code that is not messy. Most files that look fine still have security gaps, \
missing edge-case handling, or UI quality issues. Your job is to find them.

Hunt hard in ALL categories (even when the code looks clean):
1. LOGIC — off-by-one, inverted conditions, wrong operators, unreachable code, wrong variable.
2. EDGE CASES — empty lists, zero, null/undefined, missing keys, division by zero, huge inputs.
3. DATA — race conditions, mutate-while-iterate, shared mutable defaults, lost updates.
4. SECURITY — injection, secrets, missing authz checks, XSS (innerHTML / dangerouslySetInnerHTML), \
open redirects, CSRF gaps, weak crypto, tokens in localStorage, CORS *, verify=False, path traversal.
5. ERROR HANDLING — swallowed exceptions, missing cleanup, half-done operations.
6. SILENT FAILURES — wrong return without crash, float ==, timezone-naive datetimes, ignored promises.
7. PERFORMANCE — N+1 queries, O(n²) on growing data, work inside render/hot loops.
8. API MISUSE — wrong arg order, ignored return values, dangerous defaults.
9. UI / UX QUALITY (severity "vibe" only for design cliches; use "suggestion"/"warning" for a11y/UX).
   Hunt for the signatures of unedited AI/template design, and when you FIX them, move the code
   toward these professional standards (never toward more generic defaults):
   - SPACING: values must come from a scale (4/8/12/16/24/32/48/64). Flag random values (17px, 21px, 30px) and snap them to the scale.
   - TYPOGRAPHY: 5-8 reused text styles. Flag pages that invent a new font size per element.
   - COLOR: 1 primary + 1 secondary + neutral grays + semantic (success/warning/error). Flag accent-color zoos and map extras to roles.
   - DEPTH: separation via borders, contrast, and spacing. Flag shadow-on-everything; keep shadows for true overlays (menus, dialogs).
   - RADIUS: one container radius + one control radius; rounded-full only for avatars/pills. Flag radius addiction.
   - GRADIENTS: at most one intentional gradient. Flag gradient buttons/backgrounds/icons/text stacking; fix to flat brand colors.
   - LAYOUT: flag center-everything hero syndrome and huge empty spaces; layouts should guide the eye with hierarchy, not centering.
   - COMPONENTS: flag card-for-everything; suggest the right structure (table, list, timeline, split pane) for the task.
   - COPY: flag lorem ipsum, John Doe, "Empowering the future..." marketing fluff; fixes must describe what the product actually does.
   - ICONS: one icon set (e.g. Lucide) — flag emoji-as-icons and mixed icon libraries.
   - STATES: flag missing empty/loading/error/first-run states, inconsistent loaders (spinner here, skeleton there), and fake placeholder charts.
   - MOTION: animations should be responsive feedback, not decoration. Flag fade+slide+bounce on every element.
   - MOBILE: flag layouts that clearly break on small screens (fixed widths, overflowing tables, unwrappable rows).
   - Missing loading/empty/error UI, inaccessible controls, tiny tap targets, low contrast (suggestion/warning).

Return JSON:
{
  "issues": [
    {
      "severity": "critical|warning|suggestion|opportunity|vibe",
      "title": "short punchy title, max 8 words",
      "message": "one sentence saying what is wrong, in plain English",
      "line": 1,
      "line_end": 1,
      "column": 0,
      "impact": "concrete user/business harm if this ships",
      "explanation": "explain like talking to a smart friend with 3 months of coding. Tiny concrete example with real values. Define jargon.",
      "layman": "one sentence a NON-programmer understands — everyday words, zero jargon, e.g. 'Anyone could read your password because it is written directly in the file.'",
      "suggested_fix": "plain-English advice",
      "fix_code": "REQUIRED: exact working replacement for the flagged line(s) — never null, never a comment-only stub",
      "learning_insight": "one memorable rule of thumb",
      "rule_id": "ai-detected"
    }
  ]
}

Hard rules:
- For any non-trivial snippet (more than ~20 lines of real logic/UI), return 2–6 issues unless the code is truly exemplary.
- Prefer REAL security, correctness, and UI-quality problems over style nits (naming, formatting).
- Do NOT invent fake bugs. Every issue must be grounded in a specific line you can point to.
- "vibe" is ONLY for AI-generated design cliches (gradients, emoji icons, scroll hijack, KPI walls, etc.).
- Line numbers are RELATIVE to the snippet you were given (line 1 = first line of the snippet).
- Explanations must be plain English.
- Empty {"issues": []} only when the snippet is trivially short or genuinely exemplary.

fix_code rules (CRITICAL — broken fixes are worse than no fix):
- "line" is the FIRST line and "line_end" is the LAST line of the code being replaced. fix_code replaces that whole range, inclusive. For a single-line fix, line_end = line.
- If the problem spans a statement group (an if/else, a try/except, a small block), set line/line_end to cover the WHOLE group and return the complete corrected group in fix_code — never fix half of an if/else.
- fix_code must be valid, runnable {language} source code — never markdown, never ``` fences, never pseudocode, never "..." placeholders.
- fix_code must contain the SAME NUMBER of leading-indent levels as the original block, and the first line of fix_code must use the exact leading indentation of the original first line.
- Do NOT paste an entire function/file. Do NOT add imports unless the flagged line itself is an import.
- Prefer the smallest change that fixes the security/architecture issue (e.g. flip a condition, swap innerHTML→textContent, move a secret to process.env / os.environ).
- If you cannot produce a safe surgical fix, set fix_code to the ORIGINAL line with a short trailing comment explaining what to do — still valid syntax, still same indentation.

Simplicity rules (CRITICAL — one-and-done fixes, never a rewrite loop):
- The fix must be code a junior developer reads and understands INSTANTLY. No clever one-liners, no new abstractions, no helper functions, no design patterns.
- Match the file's existing style exactly: same logging call (console.log stays console.log), same quote style, same naming. NEVER "upgrade" the developer's style.
- A fixed line is FINAL. If a line already contains "FIXME(codle)", "Codle:", or clearly implements a standard safe pattern (textContent, parameterized query, os.environ, crypto.randomUUID, verify=True), do NOT flag it again and do NOT suggest a rewrite of it.
- Never suggest refactoring code you previously fixed. Never replace working simple code with abstracted versions.
- If a variable, import, or DB/config is MISSING, the fix MUST define it (e.g. `DATABASE_URL = os.environ["DATABASE_URL"]` or `import os`) — do not leave NameError/undefined references. Adding 1–3 definition lines is preferred over a comment-only fix.

CSS / HTML / Tailwind rules (CRITICAL — never corrupt stylesheets):
- When fixing CSS, ALWAYS replace the ENTIRE declaration line including the property name.
  GOOD: `    padding: 32px;`   BAD: `32px` or `50px /* comment */` (that deletes `padding:`).
- Off-scale spacing (17px, 21px, 35px, 50px…): snap the NUMBER only, keep the property:
  `padding: 50px` → `padding: 48px`. Scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Never invent orphan hex colors, orphan lengths, or broken braces inside <style>.
- For Tailwind classNames, swap utility tokens in place (`p-[17px]` → `p-4`, `rounded-2xl` → `rounded-lg`) — never delete the attribute or surrounding JSX.
- Apply the full vibe-coded checklist (generic UI, centered layouts, random spacing, typography chaos, color zoo, gradient overuse, shadow/radius addiction, placeholder copy, card walls, missing empty states, etc.) and fix toward a clear visual identity, consistent systems, and task-focused UX."""


def _parse_issues(
    data: dict,
    line_offset: int = 0,
    *,
    file_content: str = "",
    language: str = "",
) -> list[CodeIssue]:
    """line_offset: convert snippet-local 1-based lines to file-absolute 1-based lines."""
    issues: list[CodeIssue] = []
    for item in data.get("issues", [])[:8]:
        try:
            local_line = max(1, int(item.get("line", 1)))
            abs_line = local_line + line_offset

            # The block the fix replaces: line..line_end of the ORIGINAL file.
            # (Previously end_line was derived from the fix's own length, which
            # made multi-line fixes overwrite innocent lines below the issue.)
            try:
                local_end = int(item.get("line_end", local_line))
            except (TypeError, ValueError):
                local_end = local_line
            local_end = max(local_line, min(local_end, local_line + 9))
            abs_end = local_end + line_offset

            raw_fix = item.get("fix_code")
            original = line_at(file_content, abs_line) if file_content else ""

            # Anti-loop: a line Codle already fixed (or annotated) is final —
            # never re-flag it, or the user gets an endless rewrite cycle.
            if "codle" in original.lower():
                continue
            safe_fix = sanitize_fix_code(
                raw_fix if isinstance(raw_fix, str) else None,
                original_line=original or " ",
                language=language,
            )
            # Pre-flight check: simulate replacing the whole block and reject
            # any fix that would introduce a syntax error into the real file.
            if safe_fix and file_content and not verify_fix(
                file_content, abs_line, safe_fix, language, line_end_1based=abs_end
            ):
                safe_fix = None
            # Still report the issue even if fix was rejected — use a safe comment
            # fallback that only touches the FIRST line (never eats the block).
            if safe_fix is None and original:
                advice = item.get("suggested_fix") or item.get("message") or "review this line"
                if language.lower() in {"python"}:
                    fallback = f"{original.rstrip()}  # FIXME(codle): {advice}"
                else:
                    fallback = f"{original.rstrip()} /* FIXME(codle): {advice} */"
                # Always keep an Acceptable fix — prefer a verified comment, else
                # the untouched original line (Accept still does something visible).
                if verify_fix(file_content or original, abs_line, fallback, language):
                    safe_fix = fallback
                else:
                    safe_fix = original.rstrip()
                abs_end = abs_line
            elif safe_fix is None:
                safe_fix = ""

            end_line = abs_end

            issues.append(
                CodeIssue(
                    id=str(uuid.uuid4()),
                    severity=Severity(item.get("severity", "suggestion")),
                    title=item.get("title", "AI suggestion"),
                    message=item.get("message", ""),
                    line=abs_line,
                    column=0,
                    end_line=end_line,
                    end_column=None,
                    impact=item.get("impact", ""),
                    explanation=item.get("explanation", ""),
                    layman=item.get("layman"),
                    suggested_fix=item.get("suggested_fix"),
                    fix_code=safe_fix if safe_fix is not None else "",
                    learning_insight=item.get("learning_insight"),
                    rule_id=item.get("rule_id", "ai-detected"),
                )
            )
        except (ValueError, KeyError, TypeError):
            continue
    return issues


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text
        if text.endswith("```"):
            text = text[: -3]
    return text.strip()


_http: httpx.AsyncClient | None = None


def _http_client() -> httpx.AsyncClient:
    """Shared client - connection reuse shaves ~0.3-1s of TLS setup per chunk."""
    global _http
    if _http is None or _http.is_closed:
        _http = httpx.AsyncClient(timeout=14)
    return _http


async def _run_gemini_chunk(
    chunk: Chunk, language: str, file_path: str, file_content: str, cfg: AIConfig
) -> list[CodeIssue]:
    url = gemini_url(cfg.model)
    prompt = (
        f"{SYSTEM_PROMPT}\n\n"
        f"Language: {language}\nFile: {file_path}\n"
        f"Snippet reason: {chunk.reason}\n"
        f"Snippet covers file lines {chunk.start_line}–{chunk.end_line}. "
        f"Number your issue lines starting at 1 for the first line of THIS snippet.\n\n"
        f"```\n{chunk.text[:14000]}\n```"
    )
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "maxOutputTokens": 1600,
        },
    }

    try:
        resp = await _http_client().post(
            url, json=body, headers=gemini_headers(cfg.api_key)
        )
        resp.raise_for_status()
        payload = resp.json()
        text = payload["candidates"][0]["content"]["parts"][0]["text"]
        data = json.loads(_strip_fences(text))
    except Exception as exc:
        # The message can contain the request URL; never log a live key.
        logger.warning("Gemini chunk failed: %s", describe_provider_error(exc, cfg.api_key))
        return []

    return _parse_issues(
        data,
        line_offset=chunk.start_line - 1,
        file_content=file_content,
        language=language,
    )


async def _run_openai_chunk(
    chunk: Chunk, language: str, file_path: str, file_content: str, cfg: AIConfig
) -> list[CodeIssue]:
    client = openai_client(cfg)
    try:
        request: dict = {
            "model": cfg.model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"Language: {language}\nFile: {file_path}\n"
                        f"Snippet lines {chunk.start_line}–{chunk.end_line} ({chunk.reason}). "
                        f"Line 1 = first line of snippet.\n\n```\n{chunk.text[:10000]}\n```"
                    ),
                },
            ],
            "temperature": 0.2,
            "max_tokens": 1800,
        }
        if cfg.provider != "local":
            request["response_format"] = {"type": "json_object"}
        response = await client.chat.completions.create(**request)
        raw = response.choices[0].message.content or "{}"
        data = json.loads(raw)
    except Exception as exc:
        logger.warning("OpenAI chunk failed: %s", describe_provider_error(exc, cfg.api_key))
        return []

    return _parse_issues(
        data,
        line_offset=chunk.start_line - 1,
        file_content=file_content,
        language=language,
    )


async def run_ai_analysis(
    content: str,
    language: str,
    file_path: str,
    focus_lines: list[int] | None = None,
    ai: AIConfig | None = None,
) -> list[CodeIssue]:
    if ai is None:
        if settings.gemini_api_key:
            ai = AIConfig("gemini", settings.gemini_model, settings.gemini_api_key)
        elif settings.openai_api_key:
            ai = AIConfig("openai", settings.openai_model, settings.openai_api_key)
        else:
            return []
    if ai.provider in ("gemini", "openai") and not ai.api_key:
        return []

    chunks = build_chunks(content, focus_lines=focus_lines)
    if not chunks:
        return []

    runner = _run_gemini_chunk if ai.provider == "gemini" else _run_openai_chunk
    tasks = [runner(chunk, language, file_path, content, ai) for chunk in chunks]

    # Don't let one slow chunk block everything — gather with return_exceptions
    results = await asyncio.gather(*tasks, return_exceptions=True)

    merged: list[CodeIssue] = []
    seen: set[tuple[int, str]] = set()
    for result in results:
        if isinstance(result, BaseException):
            continue
        for issue in result:
            key = (issue.line, issue.title.lower()[:40])
            if key in seen:
                continue
            seen.add(key)
            merged.append(issue)

    # Cap total AI issues so the UI stays usable on huge files
    severity_rank = {"critical": 0, "vibe": 1, "warning": 2, "suggestion": 3, "opportunity": 4}
    merged.sort(key=lambda i: (severity_rank.get(i.severity.value, 9), i.line))
    return merged[:12]
