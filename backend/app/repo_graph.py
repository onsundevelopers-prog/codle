"""Build a real repository graph from fetched source files.

The graph is deterministic and evidence-backed: every node and edge comes from
a file that was actually read. It powers the visual workspace, impact analysis
and rescan diffs. No language model is used here.

Limits: regex/static parsing only. Dynamic imports and runtime wiring can be
missed. Every graph carries ``analysis: "static"`` so callers can say so.
"""

from __future__ import annotations

import hashlib
import json
import posixpath
import re
from collections import Counter, defaultdict
from datetime import UTC, datetime
from typing import Any

MAX_GRAPH_FILES = 400
MAX_GRAPH_FINDINGS = 500
MAX_GRAPH_ISSUES = 40

EXTENSION_LANGUAGES = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".css": "css",
    ".scss": "scss",
    ".less": "less",
    ".html": "html",
    ".htm": "html",
    ".json": "json",
    ".vue": "vue",
    ".svelte": "svelte",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
    ".rb": "ruby",
    ".php": "php",
    ".cs": "csharp",
    ".c": "c",
    ".h": "c",
    ".cpp": "cpp",
    ".sql": "sql",
    ".md": "markdown",
    ".mdx": "markdown",
    ".sh": "shell",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".toml": "toml",
}

_SKIP_DIRS = {
    "node_modules",
    "vendor",
    "dist",
    "build",
    ".git",
    "__pycache__",
    ".next",
    ".nuxt",
    ".venv",
    "venv",
    "coverage",
    ".turbo",
    "target",
    "out",
}

_SKIP_FILE_SUFFIXES = (
    ".lock",
    ".min.js",
    ".min.css",
    ".map",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".pdf",
    ".zip",
    ".woff",
    ".woff2",
    ".ttf",
    ".mp4",
    ".svg",
)

_RESOLVE_EXTENSIONS = (
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".json",
    ".css",
    ".scss",
    ".vue",
    ".svelte",
)

_SERVICE_PACKAGES: dict[str, str] = {
    "stripe": "Stripe",
    "@stripe/stripe-js": "Stripe",
    "@supabase/supabase-js": "Supabase",
    "@supabase/ssr": "Supabase",
    "firebase": "Firebase",
    "firebase-admin": "Firebase",
    "openai": "OpenAI",
    "anthropic": "Anthropic",
    "@anthropic-ai/sdk": "Anthropic",
    "@google/generative-ai": "Google Gemini",
    "@google/genai": "Google Gemini",
    "google-generativeai": "Google Gemini",
    "resend": "Resend",
    "nodemailer": "Email (SMTP)",
    "sendgrid": "SendGrid",
    "@sendgrid/mail": "SendGrid",
    "twilio": "Twilio",
    "redis": "Redis",
    "ioredis": "Redis",
    "@upstash/redis": "Redis",
    "pg": "PostgreSQL",
    "postgres": "PostgreSQL",
    "psycopg": "PostgreSQL",
    "psycopg2": "PostgreSQL",
    "sqlalchemy": "PostgreSQL",
    "prisma": "Prisma",
    "@prisma/client": "Prisma",
    "drizzle-orm": "Drizzle ORM",
    "mongoose": "MongoDB",
    "mongodb": "MongoDB",
    "pymongo": "MongoDB",
    "@clerk/nextjs": "Clerk",
    "@clerk/clerk-react": "Clerk",
    "auth0": "Auth0",
    "@auth0/nextjs-auth0": "Auth0",
    "@sentry/node": "Sentry",
    "@sentry/nextjs": "Sentry",
    "sentry-sdk": "Sentry",
    "boto3": "AWS",
    "@aws-sdk/client-s3": "AWS S3",
    "razorpay": "Razorpay",
    "@paddle/paddle-node-sdk": "Paddle",
    "@lemonsqueezy/lemonsqueezy.js": "Lemon Squeezy",
    "cloudinary": "Cloudinary",
    "socket.io": "Socket.IO",
    "ws": "WebSocket",
    "openai-whisper": "Whisper",
}

_FRAMEWORK_PACKAGES: dict[str, str] = {
    "next": "Next.js",
    "react": "React",
    "vue": "Vue",
    "svelte": "Svelte",
    "express": "Express",
    "fastify": "Fastify",
    "fastapi": "FastAPI",
    "flask": "Flask",
    "django": "Django",
    "vite": "Vite",
    "electron": "Electron",
}


_SENSITIVE_PATH_PARTS = {".git", ".ssh", ".aws", ".gnupg", ".kube", ".docker"}
_SENSITIVE_BASENAMES = {
    ".npmrc",
    ".pypirc",
    ".netrc",
    ".git-credentials",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
    "credentials.json",
}
_SENSITIVE_SUFFIXES = (".pem", ".key", ".p12", ".pfx", ".jks", ".keystore")


def is_sensitive_source_path(rel: str) -> bool:
    """True for paths that often hold secrets. Do not read them for viewers or AI."""
    parts = [part.lower() for part in rel.replace("\\", "/").split("/") if part]
    if not parts:
        return False
    base = parts[-1]
    if any(part in _SENSITIVE_PATH_PARTS for part in parts):
        return True
    if base.startswith(".env"):
        return True
    return base in _SENSITIVE_BASENAMES or base.endswith(_SENSITIVE_SUFFIXES)


def normalize_path(path: str) -> str:
    value = str(path or "").replace("\\", "/").strip()
    while value.startswith("./"):
        value = value[2:]
    value = re.sub(r"/{2,}", "/", value).lstrip("/")
    value = posixpath.normpath(value) if value else ""
    return "" if value == "." else value


def language_for_path(path: str, fallback: str = "") -> str:
    lower = path.lower()
    dot = lower.rfind(".")
    if dot >= 0:
        lang = EXTENSION_LANGUAGES.get(lower[dot:])
        if lang:
            return lang
    return (fallback or "text").lower()


def file_key(path: str) -> str:
    return f"file:{normalize_path(path)}"


def _line_at(content: str, index: int) -> int:
    return content.count("\n", 0, index) + 1


def _package_name(specifier: str, language: str) -> str:
    spec = specifier.strip()
    if language == "python":
        return spec.split(".", 1)[0]
    if spec.startswith("@"):
        parts = spec.split("/")
        return "/".join(parts[:2]) if len(parts) >= 2 else spec
    return spec.split("/", 1)[0]


def _is_local_specifier(specifier: str, language: str) -> bool:
    if language == "python":
        return specifier.startswith(".")
    return specifier.startswith(".") or specifier.startswith("@/") or specifier.startswith("~/")


_JS_IMPORT = re.compile(
    r"""\bimport\s+(?:type\s+)?(?:[A-Za-z0-9_*\s{},$]{0,500}?\s+from\s+)?['"]([^'"]+)['"]"""
)
_JS_EXPORT_FROM = re.compile(
    r"""\bexport\s+(?:type\s+)?(?:\*|\{[^}]{0,500}\})[^'"]{0,120}?\s+from\s+['"]([^'"]+)['"]"""
)
_JS_REQUIRE = re.compile(r"""\brequire\(\s*['"]([^'"]+)['"]\s*\)""")
_JS_DYNAMIC = re.compile(r"""\bimport\(\s*['"]([^'"]+)['"]\s*\)""")

_PY_FROM = re.compile(
    r"^[ \t]*from[ \t]+(\.*[A-Za-z_][\w.]*|\.+)[ \t]+import[ \t]+([^\n#]+)", re.MULTILINE
)
_PY_IMPORT = re.compile(r"^[ \t]*import[ \t]+([^\n#]+)", re.MULTILINE)


def _extract_imports(content: str, language: str) -> list[str]:
    specs: list[str] = []
    if language in {"javascript", "typescript", "vue", "svelte"}:
        for pattern in (_JS_IMPORT, _JS_EXPORT_FROM, _JS_REQUIRE, _JS_DYNAMIC):
            for match in pattern.finditer(content):
                specs.append(match.group(1).strip())
    elif language == "python":
        for match in _PY_FROM.finditer(content):
            module = match.group(1).strip()
            names = match.group(2)
            specs.append(module + ":" + names.strip())
        for match in _PY_IMPORT.finditer(content):
            names = re.sub(r"\s+as\s+\w+", "", match.group(1))
            for part in names.split(","):
                name = part.strip().split(" ")[0]
                if name:
                    specs.append(name)
    # De-duplicate while keeping order.
    seen: set[str] = set()
    result: list[str] = []
    for spec in specs:
        if spec and spec not in seen:
            seen.add(spec)
            result.append(spec)
    return result


def _resolve_js(specifier: str, from_path: str, paths: set[str]) -> str | None:
    base = posixpath.dirname(from_path)
    if specifier.startswith("."):
        target = posixpath.normpath(posixpath.join(base, specifier))
        candidates = [target]
    elif specifier.startswith("@/") or specifier.startswith("~/"):
        rest = specifier[2:]
        candidates = [rest, f"src/{rest}", f"app/{rest}"]
    else:
        return None

    for candidate in candidates:
        if candidate in paths:
            return candidate
        for ext in _RESOLVE_EXTENSIONS:
            if candidate + ext in paths:
                return candidate + ext
        for ext in _RESOLVE_EXTENSIONS:
            index = f"{candidate}/index{ext}"
            if index in paths:
                return index
        if candidate.endswith((".js", ".jsx", ".mjs")):
            stem = candidate.rsplit(".", 1)[0]
            for ext in (".ts", ".tsx", ".mts", ".cts"):
                if stem + ext in paths:
                    return stem + ext
    return None


def _resolve_python(
    module: str,
    names: str,
    from_path: str,
    paths: set[str],
    *,
    is_from: bool,
) -> str | None:
    base = posixpath.dirname(from_path)

    def find(candidate: str) -> str | None:
        candidate = normalize_path(candidate)
        if candidate in paths:
            return candidate
        if candidate.endswith(".py") and candidate in paths:
            return candidate
        for suffix in (".py", "/__init__.py"):
            full = normalize_path(candidate if candidate.endswith("/") else candidate + suffix)
            if full in paths:
                return full
        return None

    if module.startswith("."):
        dots = len(module) - len(module.lstrip("."))
        rest = module[dots:]
        up = base
        for _ in range(dots - 1):
            up = posixpath.dirname(up)
        parts = [p for p in rest.split(".") if p]
        candidate = posixpath.join(up, *parts) if parts else up
        found = find(candidate)
        if found:
            return found
        if is_from and not parts:
            for name in names.split(","):
                target = name.strip().split(" ")[0]
                if target and target != "*":
                    found = find(posixpath.join(up, target))
                    if found:
                        return found
        return None

    parts = module.split(".")
    for prefix in ("", "src/", "backend/", "app/"):
        found = find(prefix + "/".join(parts))
        if found:
            return found
    if is_from:
        for name in names.split(","):
            target = name.strip().split(" ")[0]
            if target and target != "*":
                for prefix in ("", "src/", "backend/", "app/"):
                    found = find(prefix + "/".join(parts + [target]))
                    if found:
                        return found
    return None


_JS_EXPORT_NAMED = re.compile(
    r"""\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)"""
)
_JS_EXPORT_LIST = re.compile(r"""\bexport\s*\{([^}]{0,600})\}""")
_PY_DEF = re.compile(r"^(?:async[ \t]+def|def|class)[ \t]+([A-Za-z_]\w*)", re.MULTILINE)


def _extract_exports(content: str, language: str) -> list[str]:
    names: list[str] = []
    if language in {"javascript", "typescript", "vue", "svelte"}:
        for match in _JS_EXPORT_NAMED.finditer(content):
            names.append(match.group(1))
        for match in _JS_EXPORT_LIST.finditer(content):
            for part in match.group(1).split(","):
                name = part.strip().split(" as ")[0].strip()
                if re.match(r"^[A-Za-z_$][\w$]*$", name):
                    names.append(name)
    elif language == "python":
        for match in _PY_DEF.finditer(content):
            names.append(match.group(1))
    seen: set[str] = set()
    result: list[str] = []
    for name in names:
        if name not in seen:
            seen.add(name)
            result.append(name)
    return result[:60]


_ROUTE_DECORATOR = re.compile(
    r"""@(\w+)\.(get|post|put|patch|delete|route)\(\s*['"]([^'"]+)['"]([^)]{0,300})\)""",
    re.MULTILINE,
)
_PY_DEF_AFTER = re.compile(r"^(?:async[ \t]+)?def[ \t]+([A-Za-z_]\w*)", re.MULTILINE)
_API_PREFIX = re.compile(r"""(?:APIRouter|Blueprint)\([^)]*?(?:prefix|url_prefix)\s*=\s*['"]([^'"]+)['"]""", re.DOTALL)
_EXPRESS_ROUTE = re.compile(
    r"""(?:^|[^\w.])(?:app|router|server)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]""",
    re.MULTILINE,
)
_NEXT_METHODS = re.compile(r"""\bexport\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b""")
_NEXT_REQ_METHOD = re.compile(r"""req(?:uest)?\.method\s*===?\s*['"](GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)['"]""")
_JS_FUNCTION_ARGS = re.compile(
    r"""\(\s*(?:req(?:uest)?[^,)]*,\s*res(?:ponse)?[^,)]*|request[^,)]*)\)\s*(?:=>)?\s*(?:\{)?\s*(?:async\s+)?(?:function\s+)?([A-Za-z_$][\w$]*)??"""
)


def _next_route_path(segments: list[str]) -> str:
    clean: list[str] = []
    for seg in segments:
        if not seg:
            continue
        if seg.startswith("(") and seg.endswith(")"):
            continue
        if seg.startswith("@"):
            continue
        if seg.startswith("[[...") and seg.endswith("]]"):
            clean.append("*" + seg[5:-2])
            continue
        if seg.startswith("[...") and seg.endswith("]"):
            clean.append("*" + seg[4:-1])
            continue
        if seg.startswith("[") and seg.endswith("]"):
            clean.append(":" + seg[1:-1])
            continue
        clean.append(seg)
    return "/" + "/".join(clean)


def _extract_routes(path: str, content: str, language: str) -> list[dict[str, Any]]:
    routes: list[dict[str, Any]] = []
    parts = path.split("/")
    lower = path.lower()

    # Next.js app router: app/**/page.(tsx|jsx|ts|js) and route.*
    app_index = -1
    for marker in ("app", "src/app"):
        prefix_parts = marker.split("/")
        for i in range(len(parts) - len(prefix_parts)):
            if parts[i : i + len(prefix_parts)] == prefix_parts:
                app_index = i + len(prefix_parts) - 1
                break
        if app_index >= 0:
            break
    base = parts[-1]
    if app_index >= 0 and re.match(r"^(page|route)\.(tsx|jsx|ts|js|mjs)$", base, re.IGNORECASE):
        segments = parts[app_index + 1 : -1]
        route_path = _next_route_path(segments)
        if base.lower().startswith("page."):
            routes.append(
                {
                    "method": "GET",
                    "path": route_path,
                    "line": 1,
                    "handler": "default",
                    "framework": "nextjs",
                }
            )
        else:
            methods = sorted(set(_NEXT_METHODS.findall(content))) or ["GET"]
            for method in methods:
                routes.append(
                    {
                        "method": method,
                        "path": route_path,
                        "line": _line_at(content, content.find(method)) if method in content else 1,
                        "handler": method,
                        "framework": "nextjs",
                    }
                )
        return routes

    # Next.js pages router: pages/**/*.(tsx|jsx|ts|js)
    pages_index = -1
    for marker in ("pages", "src/pages"):
        prefix_parts = marker.split("/")
        for i in range(len(parts) - len(prefix_parts)):
            if parts[i : i + len(prefix_parts)] == prefix_parts:
                pages_index = i + len(prefix_parts) - 1
                break
        if pages_index >= 0:
            break
    if (
        pages_index >= 0
        and language in {"javascript", "typescript"}
        and base.lower().rsplit(".", 1)[0] not in {"_app", "_document", "_error", "404", "500"}
    ):
        segments = parts[pages_index + 1 :]
        segments[-1] = segments[-1].rsplit(".", 1)[0]
        if segments and segments[-1] == "index":
            segments = segments[:-1]
        if segments and segments[0] == "api":
            route_path = _next_route_path(segments)
            methods = sorted(set(_NEXT_REQ_METHOD.findall(content))) or ["ANY"]
            for method in methods:
                routes.append(
                    {
                        "method": method,
                        "path": route_path,
                        "line": 1,
                        "handler": segments[-1] if segments else "api",
                        "framework": "nextjs",
                    }
                )
            return routes
        routes.append(
            {
                "method": "GET",
                "path": _next_route_path(segments),
                "line": 1,
                "handler": segments[-1] if segments else "index",
                "framework": "nextjs",
            }
        )
        return routes

    if language == "python":
        prefix_match = _API_PREFIX.search(content)
        prefix = (prefix_match.group(1).rstrip("/") if prefix_match else "")
        for match in _ROUTE_DECORATOR.finditer(content):
            kind = match.group(2).lower()
            raw_path = match.group(3).strip()
            rest = match.group(4) or ""
            handler_match = _PY_DEF_AFTER.search(content, match.end())
            handler = handler_match.group(1) if handler_match else ""
            if kind == "route":
                methods_match = re.search(r"methods\s*=\s*\[([^\]]+)\]", rest)
                methods = (
                    [m.strip(" '\"") .upper() for m in methods_match.group(1).split(",")]
                    if methods_match
                    else ["GET"]
                )
            else:
                methods = [kind.upper()]
            full_path = "/" + "/".join(p for p in (prefix + "/" + raw_path).split("/") if p)
            for method in methods:
                routes.append(
                    {
                        "method": method,
                        "path": full_path,
                        "line": _line_at(content, match.start()),
                        "handler": handler,
                        "framework": "python",
                    }
                )
        return routes

    if language in {"javascript", "typescript"}:
        for match in _EXPRESS_ROUTE.finditer(content):
            method = match.group(1).upper()
            route_path = match.group(2)
            tail = content[match.end() : match.end() + 200]
            handler_match = re.search(r"([A-Za-z_$][\w$]*)\s*(?:\)|=>|\{)", tail)
            routes.append(
                {
                    "method": method,
                    "path": route_path,
                    "line": _line_at(content, match.start()),
                    "handler": handler_match.group(1) if handler_match else "",
                    "framework": "express",
                }
            )
    return routes


_ENV_PATTERNS = (
    re.compile(r"""\bprocess\.env\.([A-Z][A-Z0-9_]{1,80})"""),
    re.compile(r"""\bprocess\.env\[\s*['"]([A-Z][A-Z0-9_]{1,80})['"]\s*\]"""),
    re.compile(r"""\bimport\.meta\.env\.([A-Z][A-Z0-9_]{1,80})"""),
    re.compile(r"""\bDeno\.env\.get\(\s*['"]([A-Z][A-Z0-9_]{1,80})['"]"""),
    re.compile(r"""\bos\.environ\.get\(\s*['"]([A-Z][A-Z0-9_]{1,80})['"]"""),
    re.compile(r"""\bos\.environ\[\s*['"]([A-Z][A-Z0-9_]{1,80})['"]\s*\]"""),
    re.compile(r"""\bos\.getenv\(\s*['"]([A-Z][A-Z0-9_]{1,80})['"]"""),
)
_DOTENV_NAME = re.compile(r"^[ \t]*(?:export[ \t]+)?([A-Z][A-Z0-9_]{1,80})[ \t]*=", re.MULTILINE)


def _extract_env(content: str, path: str) -> list[str]:
    base = posixpath.basename(path).lower()
    if base.startswith(".env") or base.endswith(".env.example"):
        return sorted(set(_DOTENV_NAME.findall(content)))
    names: set[str] = set()
    for pattern in _ENV_PATTERNS:
        names.update(pattern.findall(content))
    return sorted(names)


def _is_test_file(path: str) -> bool:
    lower = path.lower()
    base = posixpath.basename(lower)
    return (
        "/__tests__/" in f"/{lower}/"
        or "/tests/" in f"/{lower}/"
        or base.startswith("test_")
        or ".test." in base
        or ".spec." in base
    )


def _is_example_env(path: str) -> bool:
    base = posixpath.basename(path).lower()
    return base in {".env.example", ".env.sample", ".env.template"}


def _import_edges(
    files: list[dict[str, Any]], file_paths: set[str]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, list[str]], list[str]]:
    edges: list[dict[str, Any]] = []
    unresolved: list[str] = []
    importers: dict[str, list[str]] = defaultdict(list)
    packages: Counter[str] = Counter()
    package_files: dict[str, set[str]] = defaultdict(set)

    for info in files:
        path = info["path"]
        language = info["language"]
        raw_specs = _extract_imports(info["content"], language)
        seen_targets: set[str] = set()
        seen_external: set[str] = set()
        for raw in raw_specs:
            if language == "python" and ":" in raw:
                module, names = raw.split(":", 1)
                target = _resolve_python(module, names, path, file_paths, is_from=True)
                package = None if target else _package_name(module, language)
            elif raw.startswith(".") and language == "python":
                target = _resolve_python(raw, "", path, file_paths, is_from=False)
                package = None if target else None
            elif language == "python":
                target = _resolve_python(raw, "", path, file_paths, is_from=False)
                package = None if target else _package_name(raw, language)
            else:
                target = _resolve_js(raw, path, file_paths)
                package = None if target else (raw.split("/")[0] if raw.startswith("@") else None)
                if not target and not _is_local_specifier(raw, language):
                    package = _package_name(raw, language)
                    if raw.startswith("node:"):
                        package = None
                elif not target:
                    unresolved.append(f"{path}: {raw}")
            if target:
                if target not in seen_targets:
                    seen_targets.add(target)
                    edges.append(
                        {
                            "from": file_key(path),
                            "to": file_key(target),
                            "specifier": raw if language != "python" or ":" not in raw else raw.split(":", 1)[0],
                            "external": False,
                        }
                    )
                    importers[target].append(path)
                info["imports"].append(target)
            elif package:
                if package not in seen_external:
                    seen_external.add(package)
                    info["external"].append(package)
                packages[package] += 1
                package_files[package].add(path)
    package_list = [
        {"name": name, "count": count, "files": sorted(package_files[name])}
        for name, count in sorted(packages.items(), key=lambda item: (-item[1], item[0]))
    ]
    return edges, package_list, {k: sorted(set(v)) for k, v in importers.items()}, unresolved


def _find_cycles(edges: list[dict[str, Any]]) -> list[list[str]]:
    adjacency: dict[str, list[str]] = defaultdict(list)
    for edge in edges:
        adjacency[edge["from"]].append(edge["to"])
    index = 0
    indices: dict[str, int] = {}
    low: dict[str, int] = {}
    stack: list[str] = []
    on_stack: set[str] = set()
    components: list[list[str]] = []

    def strongconnect(node: str) -> None:
        nonlocal index
        indices[node] = index
        low[node] = index
        index += 1
        stack.append(node)
        on_stack.add(node)
        for nxt in adjacency.get(node, []):
            if nxt not in indices:
                strongconnect(nxt)
                low[node] = min(low[node], low[nxt])
            elif nxt in on_stack:
                low[node] = min(low[node], indices[nxt])
        if low[node] == indices[node]:
            component: list[str] = []
            while True:
                member = stack.pop()
                on_stack.discard(member)
                component.append(member)
                if member == node:
                    break
            if len(component) > 1:
                components.append(sorted(component))

    import sys

    old_limit = sys.getrecursionlimit()
    sys.setrecursionlimit(max(old_limit, 10000))
    try:
        for node in list(adjacency):
            if node not in indices:
                strongconnect(node)
    finally:
        sys.setrecursionlimit(old_limit)
    return components


def _finding_key(rule_id: str, path: str, line: int) -> str:
    return f"finding:{rule_id}:{path}:{line}"


def build_repo_graph(
    files: list[dict[str, Any]],
    findings: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a deterministic repository graph from source files."""

    normalized: list[dict[str, Any]] = []
    seen_paths: set[str] = set()
    for item in files[:MAX_GRAPH_FILES]:
        path = normalize_path(item.get("path", ""))
        if not path or path in seen_paths:
            continue
        content = str(item.get("content") or "")
        language = language_for_path(path, str(item.get("language") or ""))
        seen_paths.add(path)
        normalized.append(
            {
                "path": path,
                "language": language,
                "content": content,
                "lines": content.count("\n") + (1 if content else 0),
                "size": len(content.encode("utf-8", "replace")),
                "imports": [],
                "external": [],
                "raw_specifiers": _extract_imports(content, language),
                "exports": _extract_exports(content, language),
                "routes": [],
                "env": _extract_env(content, path),
            }
        )
    normalized.sort(key=lambda item: item["path"])
    paths = {info["path"] for info in normalized}

    edges, packages, importers, unresolved = _import_edges(normalized, paths)

    # Manifest dependencies count even when no source file imports them yet
    # (for example React in a repo whose pages use a framework loader).
    pkg_map: dict[str, dict[str, Any]] = {
        p["name"]: {"name": p["name"], "count": p["count"], "files": set(p["files"])}
        for p in packages
    }
    for info in normalized:
        if posixpath.basename(info["path"]) != "package.json":
            continue
        try:
            manifest = json.loads(info["content"])
        except (TypeError, ValueError):
            continue
        if not isinstance(manifest, dict):
            continue
        manifest_names: set[str] = set()
        for section in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
            deps = manifest.get(section)
            if isinstance(deps, dict):
                manifest_names.update(str(name) for name in deps.keys() if name)
        for name in manifest_names:
            entry = pkg_map.setdefault(name, {"name": name, "count": 0, "files": set()})
            entry["files"].add(info["path"])
    packages = [
        {"name": entry["name"], "count": entry["count"], "files": sorted(entry["files"])}
        for entry in sorted(pkg_map.values(), key=lambda item: (-item["count"], item["name"]))
    ]
    routes: list[dict[str, Any]] = []
    route_keys_seen: Counter[str] = Counter()
    for info in normalized:
        raw_routes = _extract_routes(info["path"], info["content"], info["language"])
        for route in raw_routes:
            key = f"route:{route['method']} {route['path']}"
            route_keys_seen[key] += 1
            if route_keys_seen[key] > 1:
                key = f"{key}#{route_keys_seen[key]}"
            route["key"] = key
            route["file"] = file_key(info["path"])
            route["file_path"] = info["path"]
            routes.append(route)
            info["routes"].append(
                {"method": route["method"], "path": route["path"], "line": route["line"], "handler": route["handler"]}
            )

    # SQL tables and relationships.
    tables: list[dict[str, Any]] = []
    relationships: list[dict[str, Any]] = []
    sql_files = [info for info in normalized if info["language"] == "sql"]
    if sql_files:
        try:
            from app.schema import parse_sql, relationships_from_tables

            for info in sql_files:
                parsed = parse_sql(info["content"])
                for table in parsed:
                    tables.append(
                        {
                            "key": f"table:{table['schema']}.{table['name']}",
                            "schema": table["schema"],
                            "name": table["name"],
                            "columns": table.get("columns", []),
                            "primary_key": table.get("primary_key", []),
                            "foreign_keys": table.get("foreign_keys", []),
                            "indexes": table.get("indexes", []),
                            "file": file_key(info["path"]),
                            "file_path": info["path"],
                        }
                    )
                relationships.extend(relationships_from_tables(parsed))
        except Exception:  # Parsing one SQL file must not drop the whole graph.
            pass
    for rel in relationships:
        rel["from_key"] = f"table:{rel.get('from_schema', 'public')}.{rel['from_table']}"
        rel["to_key"] = f"table:{rel.get('to_schema', 'public')}.{rel['to_table']}"

    # Aggregated env vars (names only, never values).
    env_names: dict[str, dict[str, Any]] = {}
    for info in normalized:
        for name in info["env"]:
            if _is_example_env(info["path"]):
                entry = env_names.setdefault(name, {"key": f"env:{name}", "name": name, "files": [], "examples": []})
                entry["examples"].append(info["path"])
            else:
                entry = env_names.setdefault(name, {"key": f"env:{name}", "name": name, "files": [], "examples": []})
                entry["files"].append(info["path"])
    for name, entry in env_names.items():
        entry["files"] = sorted(set(entry["files"]))
        entry["examples"] = sorted(set(entry["examples"]))
        entry["example"] = bool(entry["examples"])
        entry["used_in_code"] = bool(entry["files"])

    # Services and frameworks from real package references.
    services = [
        {
            "key": f"service:{name}",
            "name": name,
            "packages": [pkg["name"]],
            "files": pkg["files"],
            "count": pkg["count"],
        }
        for pkg in packages
        for name in [_SERVICE_PACKAGES.get(pkg["name"], "")]
        if name
    ]
    merged_services: dict[str, dict[str, Any]] = {}
    for svc in services:
        existing = merged_services.setdefault(
            svc["name"], {"key": f"service:{svc['name']}", "name": svc["name"], "packages": [], "files": [], "count": 0}
        )
        existing["packages"].extend(svc["packages"])
        existing["files"].extend(svc["files"])
        existing["count"] += svc["count"]
    for svc in merged_services.values():
        svc["packages"] = sorted(set(svc["packages"]))
        svc["files"] = sorted(set(svc["files"]))
    service_list = sorted(merged_services.values(), key=lambda item: item["name"])

    frameworks = sorted(
        {label for pkg in packages for key, label in _FRAMEWORK_PACKAGES.items() if pkg["name"] == key}
        | ({"Next.js"} if any("/app/" in f"/{info['path']}" or info["path"].startswith("app/") for info in normalized) and any(info["path"].endswith(("page.tsx", "page.ts", "page.jsx", "page.js")) for info in normalized) else set())
    )

    # Findings.
    graph_findings: list[dict[str, Any]] = []
    key_counts: Counter[str] = Counter()
    for raw in (findings or [])[:MAX_GRAPH_FINDINGS]:
        rule_id = str(raw.get("rule_id") or "")
        path_value = normalize_path(str(raw.get("file_path") or raw.get("path") or ""))
        line = int(raw.get("line") or 1)
        key = _finding_key(rule_id, path_value, line)
        key_counts[key] += 1
        if key_counts[key] > 1:
            key = f"{key}#{key_counts[key]}"
        evidence = str(raw.get("evidence") or "")
        explanation = str(raw.get("explanation") or "")
        impact = str(raw.get("impact") or "")
        graph_findings.append(
            {
                "key": key,
                "id": str(raw.get("id") or ""),
                "rule_id": rule_id,
                "severity": str(raw.get("severity") or "warning"),
                "title": str(raw.get("title") or rule_id),
                "message": str(raw.get("message") or ""),
                "file_path": path_value,
                "line": line,
                "evidence": evidence[:500],
                "explanation": explanation[:1500],
                "impact": impact[:800],
                "suggested_fix": str(raw.get("suggested_fix") or "")[:800],
                "best_action": str(raw.get("best_action") or "")[:500],
                "solutions": raw.get("solutions") if isinstance(raw.get("solutions"), list) else [],
                "fingerprint": str(raw.get("fingerprint") or ""),
            }
        )

    # Architecture issues: cycles, hotspots, large files, env drift, client secrets.
    issues: list[dict[str, Any]] = []

    def add_issue(kind: str, severity: str, title: str, detail: str, files: list[str]) -> None:
        files = sorted(set(files))
        digest = hashlib.sha1(f"{kind}:{'|'.join(files)}:{title}".encode("utf-8")).hexdigest()[:12]
        issues.append(
            {
                "key": f"arch:{kind}:{digest}",
                "kind": kind,
                "severity": severity,
                "title": title,
                "detail": detail,
                "files": files,
            }
        )

    for component in _find_cycles(edges):
        sample = ", ".join(f"`{c.split(':', 1)[1]}`" for c in component[:4])
        add_issue(
            "cycle",
            "warning",
            "Import cycle",
            f"{len(component)} files import each other in a loop ({sample}). Extract shared code or invert one dependency.",
            [c.split(":", 1)[1] for c in component],
        )
    for target, sources in sorted(importers.items()):
        if len(sources) >= 5:
            add_issue(
                "hotspot",
                "info",
                f"High fan-in: {posixpath.basename(target)}",
                f"{len(sources)} files import `{target}`. Changes here have a wide impact.",
                [target],
            )
    for info in normalized:
        if info["lines"] > 600:
            add_issue(
                "large_file",
                "info",
                f"Large file: {posixpath.basename(info['path'])}",
                f"{info['lines']} lines in `{info['path']}`. Large modules are harder to test and review.",
                [info["path"]],
            )
    example_names = {name for entry in env_names.values() if entry["example"] for name in [entry["name"]]}
    if example_names:
        used_names = {name for name, entry in env_names.items() if entry["used_in_code"]}
        missing = sorted(used_names - example_names)
        unused = sorted(example_names - used_names)
        if missing:
            add_issue(
                "env_missing",
                "warning",
                "Env vars missing from the example file",
                "Used in code but not listed in .env.example: " + ", ".join(missing[:12]),
                [entry["files"][0] for name in missing for entry in [env_names[name]] if entry["files"]][:12],
            )
        if unused:
            add_issue(
                "env_unused",
                "info",
                "Env vars in the example file are not used",
                "Listed in .env.example but not referenced in scanned code: " + ", ".join(unused[:12]),
                [example for name in unused for example in env_names[name]["examples"]][:12],
            )
    for name, entry in env_names.items():
        upper = name.upper()
        if any(upper.startswith(prefix) for prefix in ("NEXT_PUBLIC_", "VITE_", "REACT_APP_", "PUBLIC_")) and any(
            token in upper for token in ("SECRET", "PRIVATE", "PASSWORD", "TOKEN", "API_KEY", "SERVICE_ROLE")
        ):
            add_issue(
                "client_secret",
                "critical",
                f"Server variable may reach the browser: {name}",
                f"`{name}` uses a public client prefix and a secret-like name. Next.js, Vite and CRA expose these values to every visitor.",
                entry["files"] or entry["examples"],
            )

    severity_rank = {"critical": 0, "warning": 1, "info": 2}
    issues.sort(key=lambda item: (severity_rank.get(item["severity"], 9), item["kind"], item["key"]))
    issues = issues[:MAX_GRAPH_ISSUES]

    # Graph file list without source content (keep the graph small and safe).
    graph_files = [
        {
            "key": file_key(info["path"]),
            "path": info["path"],
            "language": info["language"],
            "size": info["size"],
            "lines": info["lines"],
            "imports": info["imports"],
            "external": info["external"],
            "exports": info["exports"],
            "routes": info["routes"],
            "env": info["env"],
            "imported_by": importers.get(info["path"], []),
            "is_test": _is_test_file(info["path"]),
        }
        for info in normalized
    ]

    stats = {
        "file_count": len(graph_files),
        "edge_count": len(edges),
        "route_count": len(routes),
        "env_count": len(env_names),
        "table_count": len(tables),
        "relationship_count": len(relationships),
        "service_count": len(service_list),
        "finding_count": len(graph_findings),
        "issue_count": len(issues),
        "package_count": len(packages),
        "total_lines": sum(info["lines"] for info in normalized),
    }
    hash_payload = {
        "files": [
            {
                "key": f["key"],
                "lines": f["lines"],
                "size": f["size"],
                "imports": f["imports"],
                "exports": f["exports"],
                "routes": f["routes"],
                "env": f["env"],
            }
            for f in graph_files
        ],
        "edges": sorted((e["from"], e["to"]) for e in edges),
        "routes": sorted(r["key"] for r in routes),
        "tables": sorted(
            (t["key"], len(t["columns"]), json.dumps(t["foreign_keys"], sort_keys=True)) for t in tables
        ),
        "findings": sorted(f["key"] for f in graph_findings),
        "issues": sorted(i["key"] for i in issues),
    }
    graph_hash = hashlib.sha256(json.dumps(hash_payload, sort_keys=True).encode("utf-8")).hexdigest()

    return {
        "version": 1,
        "analysis": "static",
        "generated_at": datetime.now(UTC).isoformat(),
        "stats": stats,
        "frameworks": frameworks,
        "files": graph_files,
        "imports": edges,
        "packages": packages,
        "services": service_list,
        "routes": routes,
        "env": sorted(env_names.values(), key=lambda item: item["name"]),
        "tables": tables,
        "relationships": relationships,
        "findings": graph_findings,
        "issues": issues,
        "unresolved_imports": unresolved[:100],
        "hash": graph_hash,
    }


def graph_summary(graph: dict[str, Any] | None) -> dict[str, Any]:
    if not graph:
        return {"available": False}
    return {
        "available": True,
        "hash": graph.get("hash", ""),
        "analysis": graph.get("analysis", "static"),
        "stats": graph.get("stats", {}),
        "frameworks": graph.get("frameworks", []),
        "generated_at": graph.get("generated_at"),
    }
