"""Sanitize AI-generated fix_code so Accept never inserts broken syntax.

The model often returns markdown fences, whole functions, or mid-expression
rewrites that don't match the underlined span. We normalize to a surgical,
indent-preserving replacement for the flagged line(s).
"""

from __future__ import annotations

import re


_FENCE = re.compile(r"^```(?:\w+)?\s*\n?([\s\S]*?)\n?```\s*$")
_PSEUDO = re.compile(
    r"(?i)(\bTODO\b|\bFIXME\b|\bpseudocode\b|\byour code here\b|\.\.\.\s*$|<\w+>)"
)


def _strip_fences(text: str) -> str:
    text = text.strip()
    m = _FENCE.match(text)
    if m:
        return m.group(1).rstrip()
    lines = text.split("\n")
    # Drop any line that is only a markdown fence
    lines = [ln for ln in lines if not ln.strip().startswith("```")]
    return "\n".join(lines).rstrip()


def _leading_ws(line: str) -> str:
    return line[: len(line) - len(line.lstrip(" \t"))]


def _apply_indent(fix: str, indent: str) -> str:
    """Re-indent fix lines to match the original statement indent."""
    lines = fix.split("\n")
    if not lines:
        return fix
    non_empty = [ln for ln in lines if ln.strip()]
    if not non_empty:
        return fix
    min_existing = min(len(_leading_ws(ln)) for ln in non_empty)
    out: list[str] = []
    for ln in lines:
        if not ln.strip():
            out.append("")
            continue
        stripped = ln[min_existing:] if len(_leading_ws(ln)) >= min_existing else ln.lstrip(" \t")
        out.append(indent + stripped)
    return "\n".join(out)


def sanitize_fix_code(
    fix_code: str | None,
    *,
    original_line: str,
    language: str,
) -> str | None:
    """Return safe replacement text for the flagged line, or None to drop the fix."""
    if fix_code is None:
        return None

    if fix_code.strip() == "":
        return ""

    fix = _strip_fences(fix_code)
    if not fix.strip():
        return None

    # Reject comment-only / placeholder dumps
    first_stripped = fix.split("\n")[0].strip()
    if first_stripped.startswith(("...", "…")):
        return None

    # Cap to a short surgical block. Never TRUNCATE a block (that corrupts
    # if/else groups) — an oversized fix is rejected instead.
    if fix.count("\n") > 9:
        return None

    indent = _leading_ws(original_line)
    fix = _apply_indent(fix, indent)

    # Single-line: reject clearly broken quote balance when both quote types are odd
    if "\n" not in fix:
        stripped = fix.strip()
        dq, sq = stripped.count('"'), stripped.count("'")
        if dq % 2 == 1 and sq % 2 == 1:
            return None

    if fix.rstrip() == original_line.rstrip():
        return None

    return fix


def line_at(content: str, line_1based: int) -> str:
    lines = content.split("\n")
    idx = max(0, min(len(lines) - 1, line_1based - 1))
    return lines[idx] if lines else ""
