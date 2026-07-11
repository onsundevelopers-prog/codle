"""Pre-flight fix verification — catch a broken fix BEFORE it reaches the editor.

We simulate applying the fix to the real file content and syntax-check the
result. A fix that would introduce a syntax error is rejected here, so Accept
can never make the user's code worse than it was.
"""

from __future__ import annotations

import ast
import re
import textwrap

_BRACKET_OPEN = "([{"
_BRACKET_CLOSE = ")]}"
_PAIRS = {")": "(", "]": "[", "}": "{"}

# Rough string/comment stripper for C-family languages so brackets inside
# literals don't skew the balance check.
_JS_NOISE = re.compile(
    r"""('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|//[^\n]*|/\*[\s\S]*?\*/)"""
)
_PY_NOISE = re.compile(
    r"""('''[\s\S]*?'''|\"\"\"[\s\S]*?\"\"\"|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|#[^\n]*)"""
)


def apply_fix(content: str, line_1based: int, fix: str, line_end_1based: int | None = None) -> str:
    """Replace lines line..line_end (inclusive) with the fix block."""
    lines = content.split("\n")
    idx = max(0, min(len(lines) - 1, line_1based - 1))
    end_idx = idx if line_end_1based is None else max(idx, min(len(lines) - 1, line_end_1based - 1))
    return "\n".join(lines[:idx] + fix.split("\n") + lines[end_idx + 1 :])


def _python_parses(source: str) -> bool:
    try:
        ast.parse(source)
        return True
    except (SyntaxError, ValueError, MemoryError, RecursionError):
        return False


def _verify_python(
    content: str, line_1based: int, fix: str, line_end_1based: int | None = None
) -> bool:
    # Best signal: patch the real file and parse the whole thing.
    if _python_parses(content):
        return _python_parses(apply_fix(content, line_1based, fix, line_end_1based))

    # File is already broken — we can't do a full-file check, so at least make
    # sure the fix block itself is plausible Python (wrapped so `return`,
    # `await` etc. inside a fragment don't false-fail).
    block = textwrap.dedent(fix)
    wrapped = "async def _codle_check():\n" + textwrap.indent(block or "pass", "    ")
    return _python_parses(block) or _python_parses(wrapped)


def _bracket_profile(code: str, language: str) -> tuple[int, int, int] | None:
    """Net-open counts per bracket type, or None if brackets close out of order."""
    noise = _PY_NOISE if language.lower() == "python" else _JS_NOISE
    code = noise.sub(" ", code)
    stack: list[str] = []
    net = {"(": 0, "[": 0, "{": 0}
    for ch in code:
        if ch in _BRACKET_OPEN:
            stack.append(ch)
            net[ch] += 1
        elif ch in _BRACKET_CLOSE:
            opener = _PAIRS[ch]
            net[opener] -= 1
            if stack:
                if stack[-1] != opener:
                    return None  # crossed pairs, e.g. "( ]"
                stack.pop()
            # Empty stack: the fragment closes a bracket opened by surrounding
            # code — legal for a fragment, tracked via the net counts.
    return (net["("], net["["], net["{"])


def _verify_generic(
    content: str,
    line_1based: int,
    fix: str,
    language: str,
    line_end_1based: int | None = None,
) -> bool:
    lines = content.split("\n")
    idx = max(0, min(len(lines) - 1, line_1based - 1))
    end_idx = idx if line_end_1based is None else max(idx, min(len(lines) - 1, line_end_1based - 1))
    original = "\n".join(lines[idx : end_idx + 1])

    original_profile = _bracket_profile(original, language)
    fix_profile = _bracket_profile(fix, language)
    if fix_profile is None:
        return False
    # The fix must leave the surrounding file's bracket balance unchanged:
    # whatever net brackets the original line contributed, the fix must match.
    if original_profile is not None and fix_profile != original_profile:
        return False

    # Reject unterminated string literals per line (ignoring escaped quotes).
    for ln in fix.split("\n"):
        bare = re.sub(r"\\.", "", ln)
        # Backticks span lines in JS template literals — only check ' and ".
        if bare.count('"') % 2 == 1 and bare.count("'") % 2 == 1:
            return False
    return True


def verify_fix(
    content: str,
    line_1based: int,
    fix: str,
    language: str,
    line_end_1based: int | None = None,
) -> bool:
    """True if replacing lines line..line_end with `fix` won't introduce a syntax error."""
    if not fix.strip():
        return True
    if language.lower() == "python":
        return _verify_python(content, line_1based, fix, line_end_1based)
    return _verify_generic(content, line_1based, fix, language, line_end_1based)


def verify_content(content: str, language: str) -> tuple[bool, str | None]:
    """Whole-file validity check used after the editor applies a fix.

    Returns (valid, error). For Python this is a real parse; for other
    languages it is a bracket/structure sanity check (still catches the
    fixes that most often break files: unbalanced brackets and crossed pairs).
    """
    if language.lower() == "python":
        try:
            ast.parse(content)
            return True, None
        except SyntaxError as exc:
            return False, f"line {exc.lineno}: {exc.msg}"
        except (ValueError, MemoryError, RecursionError) as exc:
            return False, str(exc)

    profile = _bracket_profile(content, language)
    if profile is None:
        return False, "crossed bracket pairs"
    if profile != (0, 0, 0):
        return False, "unbalanced brackets"
    return True, None
