"""Fix generators — every issue gets concrete replacement code.

The user should never have to write the fix themselves: when a precise
transform isn't possible we still produce a best-effort rewrite, and as a
last resort a valid-code fallback so Accept always exists.
"""

import re

PY_LANGS = {"python"}


def _is_python(language: str) -> bool:
    return language.lower() in PY_LANGS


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
) -> str:
    """Always returns replacement code for the matched span."""
    if rule_id == "empty-catch":
        result = _fix_empty_catch(matched_text, language, col)
        if result:
            return result

    generator = GENERATORS.get(rule_id)
    if generator:
        result = generator(matched_text, language)
        if result is not None:
            return result

    # Fallback: keep the code valid and inject the guidance where the
    # developer is looking. Multi-line matches are clamped to the first
    # line by the client, so an end-of-line comment is always safe there.
    first_line = matched_text.split("\n")[0]
    advice = suggested_fix or "review this code"
    if _is_python(language):
        return f"{first_line}  # FIXME(codle): {advice}"
    return f"{first_line} /* FIXME(codle): {advice} */"
