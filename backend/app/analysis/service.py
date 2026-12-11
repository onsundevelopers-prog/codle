"""Analysis orchestration — rules + AI in parallel, hotspot-aware for large files."""

import asyncio
import hashlib
import re
import time
from datetime import UTC, datetime

from app.ai_provider import AIConfig
from app.analysis.ai import run_ai_analysis
from app.analysis.decision import enrich
from app.analysis.rules import run_rules
from app.models import AnalyzeRequest, AnalyzeResponse, CodeIssue

# Repeat analyses of unchanged content (debounce refires, saves, tab switches)
# hit this cache and return in <1ms instead of re-calling the AI.
_CACHE_TTL_SECONDS = 120
_CACHE_MAX_ENTRIES = 128
_cache: dict[str, tuple[float, AnalyzeResponse]] = {}


def _cache_key(request: AnalyzeRequest, use_ai: bool, ai: AIConfig | None) -> str:
    digest = hashlib.sha256(request.content.encode("utf-8", "replace")).hexdigest()
    focus = ",".join(map(str, sorted(request.focus_lines or [])))
    provider = ai.cache_tag if use_ai and ai else "none"
    return f"{request.language}:{use_ai}:{provider}:{focus}:{digest}"


def _cache_get(key: str) -> AnalyzeResponse | None:
    entry = _cache.get(key)
    if not entry:
        return None
    stored_at, response = entry
    if time.monotonic() - stored_at > _CACHE_TTL_SECONDS:
        _cache.pop(key, None)
        return None
    return response


def _cache_put(key: str, response: AnalyzeResponse) -> None:
    if len(_cache) >= _CACHE_MAX_ENTRIES:
        oldest = min(_cache, key=lambda k: _cache[k][0])
        _cache.pop(oldest, None)
    _cache[key] = (time.monotonic(), response)

_STOPWORDS = {"the", "a", "an", "of", "in", "is", "and", "or", "to", "with", "for", "error"}


def _title_tokens(title: str) -> set[str]:
    return {
        word.rstrip("s")[:6]
        for word in re.findall(r"[a-z]+", title.lower())
        if word not in _STOPWORDS and len(word) > 3
    }


def _merge_issues(rule_issues: list[CodeIssue], ai_issues: list[CodeIssue]) -> list[CodeIssue]:
    merged: list[CodeIssue] = []
    accepted: list[tuple[int, set[str]]] = []
    severity_order = {"critical": 0, "vibe": 1, "warning": 2, "suggestion": 3, "opportunity": 4}

    for issue in sorted(
        rule_issues + ai_issues,
        key=lambda i: (severity_order.get(i.severity.value, 9), i.line),
    ):
        tokens = _title_tokens(issue.title)
        is_dup = any(
            abs(issue.line - line) <= 1 and tokens & kept_tokens
            for line, kept_tokens in accepted
        )
        if not is_dup:
            accepted.append((issue.line, tokens))
            enrich(issue)
            merged.append(issue)
    return merged


async def analyze_code(
    request: AnalyzeRequest,
    use_ai: bool = True,
    ai: AIConfig | None = None,
) -> AnalyzeResponse:
    key = _cache_key(request, use_ai, ai)
    cached = _cache_get(key)
    if cached is not None:
        return cached

    # Rules are instant — always run. AI runs in parallel so large files don't
    # wait for a serial rules→AI pipeline.
    rules_task = asyncio.to_thread(run_rules, request.content, request.language)

    if use_ai:
        ai_task = run_ai_analysis(
            request.content,
            request.language,
            request.file_path,
            focus_lines=request.focus_lines,
            ai=ai,
        )
        rule_issues, ai_issues = await asyncio.gather(rules_task, ai_task)
    else:
        rule_issues = await rules_task
        ai_issues = []

    response = AnalyzeResponse(
        issues=_merge_issues(rule_issues, ai_issues),
        analyzed_at=datetime.now(UTC).isoformat(),
    )
    _cache_put(key, response)
    return response
