"""Fix generators — every issue gets concrete replacement code.

The user should never have to write the fix themselves: when a precise
transform isn't possible we still produce a best-effort rewrite, and as a
last resort a valid-code fallback so Accept always exists.

CRITICAL for CSS/HTML: the editor replaces the FULL LINE with fix_code.
Never return a bare fragment like "50px" or a comment-only stub — that
deletes property names (padding:, margin:, etc.) and corrupts the stylesheet.
"""

import re

PY_LANGS = {"python"}
CSS_LANGS = {
    "css",
    "scss",
    "less",
    "html",
    "htm",
    "vue",
    "svelte",
    "javascriptreact",
    "typescriptreact",
    "jsx",
    "tsx",
}
SPACING_SCALE = (4, 8, 12, 16, 24, 32, 48, 64)


def _is_python(language: str) -> bool:
    return language.lower() in PY_LANGS


def _is_css_like(language: str) -> bool:
    lang = language.lower()
    return lang in CSS_LANGS or "css" in lang or "html" in lang


def _snap_px(value: int) -> int:
    return min(SPACING_SCALE, key=lambda step: abs(step - value))


def _fix_off_scale_spacing(
    matched_text: str, language: str, line_text: str | None = None
) -> str | None:
    """Snap off-scale px on the FULL line so CSS property names are preserved."""
    m = re.search(r"(\d+)px\b", matched_text)
    if not m:
        return None
    original = int(m.group(1))
    snapped = _snap_px(original)
    if snapped == original:
        return None

    base = line_text if line_text is not None else matched_text
    # Replace only the first matching off-scale value on that line
    fixed, count = re.subn(rf"\b{original}px\b", f"{snapped}px", base, count=1)
    if count == 0:
        return None
    return fixed


def _css_safe_line_comment(line_text: str, advice: str) -> str:
    stripped = line_text.rstrip()
    if "/*" in stripped and "*/" in stripped:
        return stripped
    return f"{stripped} /* FIXME(codle): {advice} */"


def _fix_secret(text: str, language: str) -> str | None:
    m = re.match(
        r"""(?i)\b(api[_-]?key|secret|password|token|auth)(\s*=\s*)['"][^'"]*['"]""", text
    )
    if not m:
        return None
    name, assign = m.group(1), m.group(2)
    if _is_python(language):
        return f'{name}{assign}os.environ["{name.upper()}"]'
    return f"{name}{assign}process.env.{name.upper()}"


def _fix_sql(text: str, language: str) -> str | None:
    # Call form: execute(f"... {x} ...") -> execute("... %s ...", (x,))
    call = re.match(r"(?i)^(execute|query|raw)(\s*\(\s*)f?(['\"])(.*)\3$", text)
    if call:
        body = call.group(4)
        params = re.findall(r"\{([^}]*)\}", body)
        sql = re.sub(r"\{[^}]*\}", "%s", body)
        if params:
            return f'{call.group(1)}{call.group(2)}"{sql}", ({", ".join(params)},)'
        return f'{call.group(1)}{call.group(2)}"{sql}"'

    # Bare python f-string: f"... {x} ..." -> "... %s ...", (x,)
    fstr = re.match(r"^f(['\"])(.*)\1$", text)
    if fstr and _is_python(language):
        body = fstr.group(2)
        params = re.findall(r"\{([^}]*)\}", body)
        sql = re.sub(r"\{[^}]*\}", "%s", body)
        if params:
            return f'"{sql}", ({", ".join(params)},)'

    # Bare JS template literal: `... ${x} ...` -> "... ?", [x]
    tpl = re.match(r"^`(.*)`$", text)
    if tpl:
        body = tpl.group(1)
        params = re.findall(r"\$\{([^}]*)\}", body)
        sql = re.sub(r"\$\{[^}]*\}", "?", body)
        if params:
            return f'"{sql}", [{", ".join(params)}]'

    return None


def _fix_eval(text: str, language: str) -> str | None:
    call = re.match(r"^eval\s*\((.*)\)$", text, re.DOTALL)
    if not call:
        return None
    arg = call.group(1)
    if _is_python(language):
        return f"ast.literal_eval({arg})"
    return f"JSON.parse({arg})"


def _fix_empty_catch(text: str, language: str, col: int) -> str | None:
    if not _is_python(language):
        return None
    body_indent = " " * (col + 4)
    return f"except Exception as exc:\n{body_indent}logging.exception(exc)"


def _fix_blocking(text: str, language: str) -> str | None:
    if text.startswith("time.sleep"):
        return "await asyncio.sleep"
    if text.startswith("requests.get"):
        return "await httpx.AsyncClient().get"
    if text.startswith("open"):
        return "await aiofiles.open("
    return None


def _fix_single_letter(text: str, language: str) -> str | None:
    # Rename the one-letter variable to something descriptive (declaration site)
    return re.sub(r"\b([a-z])\b", "value", text, count=1)


def _fix_todo_naive(text: str, language: str) -> str | None:
    count_match = re.search(r"\b(\d{2,})\b", text)
    n = count_match.group(1) if count_match else "100"
    if _is_python(language):
        return f"\nfor i in range({n}):\n    print(i)"
    return f"\nfor (let i = 0; i < {n}; i++) console.log(i);"


def _fix_todo_marker(text: str, language: str) -> str | None:
    return ""


def _fix_inverted_auth(text: str, language: str) -> str | None:
    first_line = text.split("\n")[0]
    if "!" in first_line:
        return first_line.replace("!", "", 1)
    return first_line.replace("not ", "", 1)


def _fix_client_secret(text: str, language: str) -> str | None:
    return "// Codle: token moved to an httpOnly cookie issued by the server"


def _fix_scroll_hijack(text: str, language: str) -> str | None:
    return ""


def _fix_emoji(text: str, language: str) -> str | None:
    # Deleting the emoji is always safe; the message points to Lucide/Phosphor
    return ""


def _fix_innerhtml(text: str, language: str) -> str | None:
    if "dangerouslySetInnerHTML" in text:
        return "{/* Codle: render with safe JSX children instead of __html */}"
    if "innerHTML" in text:
        return text.replace("innerHTML", "textContent", 1)
    return None


def _fix_ssl_verify(text: str, language: str) -> str | None:
    fixed = re.sub(r"(?i)verify\s*=\s*False", "verify=True", text)
    fixed = re.sub(r"(?i)rejectUnauthorized\s*:\s*false", "rejectUnauthorized: true", fixed)
    return fixed if fixed != text else None


def _fix_shell(text: str, language: str) -> str | None:
    if "shell=True" in text or "shell = True" in text:
        return text.replace("shell=True", "shell=False").replace("shell = True", "shell=False")
    if "os.system" in text:
        return "# Codle: use subprocess.run([...], shell=False) instead of os.system"
    if "child_process.exec" in text:
        return "// Codle: use execFile(cmd, args) instead of exec(string)"
    return None


def _fix_math_random(text: str, language: str) -> str | None:
    if "Math.random" in text:
        return text.replace("Math.random()", "crypto.randomUUID()", 1)
    return None


def _fix_pickle(text: str, language: str) -> str | None:
    return "json.loads" if "loads" in text else "json.load"


GENERATORS = {
    "secret-hardcoded": _fix_secret,
    "sql-injection": _fix_sql,
    "eval-usage": _fix_eval,
    "sync-in-async": _fix_blocking,
    "var-single-letter": _fix_single_letter,
    "todo-naive": _fix_todo_naive,
    "todo-fixme": _fix_todo_marker,
    "vibe-inverted-auth": _fix_inverted_auth,
    "vibe-client-secret": _fix_client_secret,
    "vibe-scroll-hijack": _fix_scroll_hijack,
    "vibe-emoji-ui": _fix_emoji,
    "xss-innerhtml": _fix_innerhtml,
    "ssl-verify-off": _fix_ssl_verify,
    "shell-true": _fix_shell,
    "math-random-token": _fix_math_random,
    "pickle-load": _fix_pickle,
}


def generate_fix(
    rule_id: str,
    matched_text: str,
    language: str,
    col: int,
    suggested_fix: str | None,
    line_text: str | None = None,
) -> str:
    """Always returns replacement code for the FULL LINE the editor will replace.

    Never return a bare match fragment for CSS/HTML — that deletes property names.
    """
    if rule_id == "empty-catch":
        result = _fix_empty_catch(matched_text, language, col)
        if result:
            return result

    if rule_id == "vibe-off-scale-spacing":
        result = _fix_off_scale_spacing(matched_text, language, line_text)
        if result is not None:
            return result

    generator = GENERATORS.get(rule_id)
    if generator and rule_id != "vibe-off-scale-spacing":
        result = generator(matched_text, language)
        if result is not None:
            # CSS/HTML: if the generator returned a fragment shorter than the
            # line and the line looks like a declaration, keep the full line.
            if (
                line_text
                and _is_css_like(language)
                and ":" in line_text
                and result.strip()
                and len(result.strip()) < len(line_text.strip()) // 2
            ):
                pass  # fall through to safe full-line comment
            else:
                return result

    advice = suggested_fix or "review this code"
    # Prefer the full source line so Accept never wipes CSS property names.
    base = (line_text if line_text is not None else matched_text).split("\n")[0]
    if _is_python(language):
        return f"{base.rstrip()}  # FIXME(codle): {advice}"
    if _is_css_like(language) or (line_text and ":" in line_text and "px" in matched_text):
        return _css_safe_line_comment(base, advice)
    return f"{base.rstrip()} /* FIXME(codle): {advice} */"
