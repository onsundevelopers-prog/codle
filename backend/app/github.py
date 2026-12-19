"""GitHub OAuth, authorized repository access and real repository scans."""

from __future__ import annotations

import base64
import hashlib
import io
import logging
import secrets
import tarfile
import time
import uuid
from typing import Any
from urllib.parse import quote, urlencode, urlparse

import httpx

from app import store
from app.analysis.service import analyze_code
from app.config import settings
from app.crypto import SecretError, decrypt_secret, encrypt_secret
from app.models import AnalyzeRequest
from app.repo_graph import build_repo_graph, is_sensitive_source_path

logger = logging.getLogger("codle.github")

GITHUB_API = "https://api.github.com"
GITHUB_AUTHORIZE = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN = "https://github.com/login/oauth/access_token"
# One scan must finish inside a Vercel function (300 s on Hobby). The budgets
# below leave headroom for the remaining HTTP round trips and the response.
MAX_FILES = 300
MAX_FILE_BYTES = 512_000
MAX_TOTAL_BYTES = 12_000_000
MAX_ARCHIVE_BYTES = 60_000_000
SCAN_DEADLINE_SECONDS = 240.0

_LANGUAGES = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".css": "css",
    ".scss": "scss",
    ".html": "html",
    ".json": "json",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
    ".rb": "ruby",
    ".php": "php",
    ".cs": "csharp",
    ".c": "c",
    ".h": "c",
    ".cpp": "cpp",
    ".sh": "shell",
    ".sql": "sql",
    ".vue": "vue",
    ".svelte": "svelte",
}


class GitHubError(Exception):
    def __init__(self, status_code: int, detail: str, retry_after: int | None = None):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.retry_after = retry_after


def encrypt_token(token: str) -> str:
    return encrypt_secret(token)


def decrypt_token(value: str) -> str:
    try:
        return decrypt_secret(value)
    except SecretError as exc:
        raise GitHubError(401, "The stored GitHub authorization cannot be read.") from exc


def _headers(token: str | None) -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Codle/0.1",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _retry_after_seconds(headers: httpx.Headers) -> int | None:
    """Seconds a client should wait, from GitHub rate-limit headers."""
    retry_after = headers.get("retry-after")
    if retry_after:
        try:
            return max(1, int(float(retry_after)))
        except ValueError:
            pass
    reset = headers.get("x-ratelimit-reset")
    if reset:
        try:
            return max(1, int(float(reset) - time.time()))
        except ValueError:
            pass
    return None


def _error_for_response(response: httpx.Response, action: str) -> GitHubError:
    """Map a GitHub response to a safe error. The raw body is never returned:
    it can echo a token or private repository data."""
    status = response.status_code
    remaining = response.headers.get("x-ratelimit-remaining")
    if status == 429 or (status == 403 and remaining == "0"):
        wait = _retry_after_seconds(response.headers) or 60
        return GitHubError(
            429,
            f"GitHub rate limit reached while {action}. Try again in {wait} seconds.",
            retry_after=wait,
        )
    if status == 403:
        return GitHubError(
            403,
            f"GitHub refused {action}. The GitHub account may not have access to this repository.",
        )
    if status == 401:
        return GitHubError(401, "GitHub rejected the authorization. Connect GitHub again.")
    if status == 404:
        return GitHubError(404, f"GitHub could not find the repository or {action}.")
    if status == 422:
        return GitHubError(422, f"GitHub could not accept the {action} request.")
    if status >= 500:
        return GitHubError(502, f"GitHub was unavailable while {action}. Try again later.")
    if status >= 400:
        return GitHubError(502, f"GitHub returned HTTP {status} while {action}.")
    return GitHubError(502, f"GitHub request failed while {action}.")


def _raise_for_github(response: httpx.Response, action: str) -> None:
    if response.status_code >= 400:
        raise _error_for_response(response, action)


async def _get_json(path: str, token: str | None) -> Any:
    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.get(GITHUB_API + path, headers=_headers(token))
    _raise_for_github(response, "reading GitHub data")
    return response.json()


def oauth_authorize_url(state: str, redirect_uri: str | None = None) -> str:
    if not settings.github_client_id:
        raise GitHubError(503, "GitHub OAuth is not configured. Set github_client_id.")
    uri = (redirect_uri or settings.github_redirect_uri).strip()
    if not uri:
        raise GitHubError(503, "GitHub OAuth redirect URI is not configured.")
    params = {
        "client_id": settings.github_client_id,
        "redirect_uri": uri,
        "scope": settings.github_scopes,
        "state": state,
        "allow_signup": "true",
    }
    return GITHUB_AUTHORIZE + "?" + urlencode(params)


async def exchange_code(code: str, redirect_uri: str | None = None) -> dict[str, Any]:
    if not settings.github_client_id or not settings.github_client_secret:
        raise GitHubError(503, "GitHub OAuth is not configured.")
    uri = (redirect_uri or settings.github_redirect_uri).strip()
    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.post(
            GITHUB_TOKEN,
            headers={"Accept": "application/json", "User-Agent": "Codle/0.1"},
            data={
                "client_id": settings.github_client_id,
                "client_secret": settings.github_client_secret,
                "code": code,
                "redirect_uri": uri,
            },
        )
    if response.status_code >= 400:
        raise GitHubError(502, f"GitHub token exchange failed with HTTP {response.status_code}.")
    payload = response.json()
    if payload.get("error"):
        raise GitHubError(401, f"GitHub authorization failed: {payload['error']}")
    token = payload.get("access_token")
    if not token:
        raise GitHubError(401, "GitHub did not return an access token.")
    return {"access_token": token, "scope": payload.get("scope", "")}


async def github_user(token: str) -> dict[str, Any]:
    user = await _get_json("/user", token)
    email = user.get("email") or ""
    if not email:
        try:
            emails = await _get_json("/user/emails", token)
            primary = next(
                (e for e in emails if e.get("primary") and e.get("verified")),
                None,
            )
            email = (primary or {}).get("email", "")
        except GitHubError:
            email = ""
    return {
        "id": int(user["id"]),
        "login": user.get("login", ""),
        "name": user.get("name") or user.get("login", ""),
        "email": email,
        "avatar_url": user.get("avatar_url"),
    }


DEVICE_CODE_URL = "https://github.com/login/device/code"
DEVICE_TOKEN_URL = "https://github.com/login/oauth/access_token"
DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code"


async def device_start() -> dict[str, Any]:
    """Start the GitHub device flow. No browser redirect, so a private preview
    host is never asked to answer a navigation from github.com."""
    if not settings.github_client_id:
        raise GitHubError(503, "GitHub OAuth is not configured. Set github_client_id.")
    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.post(
            DEVICE_CODE_URL,
            data={"client_id": settings.github_client_id, "scope": settings.github_scopes},
            headers={"Accept": "application/json"},
        )
    payload: dict[str, Any] = response.json() if response.content else {}
    if response.status_code >= 400 or payload.get("error"):
        detail = (
            payload.get("error_description")
            or payload.get("error")
            or f"HTTP {response.status_code}"
        )
        raise GitHubError(502, f"GitHub device flow is not available: {detail}")
    return payload


async def device_poll(device_code: str) -> dict[str, Any]:
    if not settings.github_client_id:
        raise GitHubError(503, "GitHub OAuth is not configured. Set github_client_id.")
    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.post(
            DEVICE_TOKEN_URL,
            data={
                "client_id": settings.github_client_id,
                "device_code": device_code,
                "grant_type": DEVICE_GRANT,
            },
            headers={"Accept": "application/json"},
        )
    return response.json() if response.content else {}


async def sign_in_with_token(token: str, scope: str = "") -> tuple[str, dict[str, Any]]:
    """Save the GitHub account and token, and return the Codle user."""
    user = await github_user(token)
    user_id = f"github:{user['id']}"
    store.upsert_user(
        user_id,
        email=user["email"],
        name=user["name"],
        picture=user["avatar_url"],
        github_login=user["login"],
    )
    granted = (scope or "").strip()
    existing = store.get_github_connection(user_id)
    if not granted and existing:
        # A token response without a scope field must not erase the scopes we
        # already know, or a later private-repo check would be wrong.
        granted = existing.get("scopes") or ""
    store.save_github_connection(
        user_id,
        github_id=user["id"],
        login=user["login"],
        token_encrypted=encrypt_token(token),
        scopes=granted,
    )
    return user_id, user


async def revoke_token(token: str) -> bool:
    """Best-effort revoke of a GitHub OAuth token for this app.

    The caller has already removed the stored grant. A failure here is not
    reported as a failure to the user, and the token is never logged.
    """
    if not settings.github_client_id or not settings.github_client_secret:
        return False
    url = f"{GITHUB_API}/applications/{quote(settings.github_client_id, safe='')}/token"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.request(
                "DELETE",
                url,
                auth=(settings.github_client_id, settings.github_client_secret),
                json={"access_token": token},
                headers={"Accept": "application/vnd.github+json", "User-Agent": "Codle/0.1"},
            )
        return response.status_code == 204
    except Exception:
        return False


def stored_scopes(user_id: str) -> set[str]:
    connection = store.get_github_connection(user_id)
    raw = (connection or {}).get("scopes") or ""
    return {part.strip() for part in str(raw).replace("\n", ",").split(",") if part.strip()}


def can_read_private_repos(user_id: str) -> bool:
    scopes = stored_scopes(user_id)
    return "repo" in scopes


async def connect_account(code: str, redirect_uri: str | None = None) -> tuple[str, dict[str, Any]]:
    token_info = await exchange_code(code, redirect_uri)
    return await sign_in_with_token(
        token_info["access_token"], token_info.get("scope", "")
    )


PREVIEW_SUFFIXES = (".agent37.app", ".freebuff.site")


def resolve_origin(value: str | None, allowed: set[str], *, is_production: bool) -> str | None:
    """Keep only origins this deployment may send the browser back to."""
    origin = normalize_origin(value)
    if not origin:
        return None
    allowed_origins = {o for o in (normalize_origin(a) for a in allowed) if o}
    if origin in allowed_origins:
        return origin
    if not is_production:
        # Local preview hosts only. A deployed build never accepts these.
        host = (urlparse(origin).hostname or "").lower()
        if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(PREVIEW_SUFFIXES):
            return origin
    return None


def normalize_origin(value: str | None) -> str | None:
    """Accept only a bare http(s) origin such as https://host.example.

    The host is lowercased and a default port is dropped, so an allowlist check
    cannot be bypassed with case or an explicit :443.
    """
    if not value:
        return None
    value = value.strip()
    if len(value) > 200 or "\\" in value or "@" in value:
        return None
    try:
        parsed = urlparse(value)
    except ValueError:
        return None
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return None
    if parsed.username or parsed.password:
        return None
    if parsed.path not in {"", "/"} or parsed.params or parsed.query or parsed.fragment:
        return None
    host = (parsed.hostname or "").lower()
    if not host:
        return None
    try:
        port = parsed.port
    except ValueError:
        return None
    default_port = 443 if parsed.scheme == "https" else 80
    netloc = host if port in (None, default_port) else f"{host}:{port}"
    if ":" in host and port not in (None, default_port):
        netloc = f"[{host}]:{port}"
    return f"{parsed.scheme}://{netloc}"


def new_state(origin: str | None = None) -> str:
    state = secrets.token_urlsafe(32)
    store.create_oauth_state(state, origin)
    return state


def consume_state(state: str) -> tuple[bool, str | None]:
    return store.consume_oauth_state(state)


def connection_token(user_id: str) -> str | None:
    connection = store.get_github_connection(user_id)
    if not connection:
        return None
    return decrypt_token(connection["token_encrypted"])


async def list_repositories(user_id: str) -> list[dict[str, Any]]:
    token = connection_token(user_id)
    if not token:
        raise GitHubError(409, "GitHub account is not connected.")
    data = await _get_json(
        "/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member",
        token,
    )
    return [
        {
            "id": repo["id"],
            "full_name": repo["full_name"],
            "name": repo["name"],
            "owner": repo["owner"]["login"],
            "private": bool(repo["private"]),
            "default_branch": repo.get("default_branch"),
            "html_url": repo.get("html_url"),
            "updated_at": repo.get("updated_at"),
        }
        for repo in data
    ]


def _language_for(path: str) -> str | None:
    dot = path.rfind(".")
    if dot < 0:
        return None
    return _LANGUAGES.get(path[dot:].lower())


def _skip_path(path: str) -> bool:
    parts = path.split("/")
    return (
        is_sensitive_source_path(path)
        or any(p in {"node_modules", "vendor", "dist", "build", ".git", "__pycache__"} for p in parts)
        or path.lower().endswith((".lock", ".min.js", ".map", ".png", ".jpg", ".jpeg", ".gif", ".pdf", ".zip"))
    )


async def _fetch_blob(owner: str, repo: str, sha: str, token: str | None) -> str | None:
    data = await _get_json(f"/repos/{quote(owner)}/{quote(repo)}/git/blobs/{sha}", token)
    if data.get("encoding") != "base64" or not data.get("content"):
        return None
    try:
        raw = base64.b64decode(data["content"])
        if b"\x00" in raw:
            return None
        return raw.decode("utf-8")
    except (ValueError, UnicodeDecodeError):
        return None


def _evidence_line(content: str, line: int) -> str:
    """The exact source line a finding points at, trimmed for storage."""
    lines = content.splitlines()
    if line < 1 or line > len(lines):
        return ""
    return lines[line - 1].strip()[:400]


def _finding(path: str, issue: Any, content: str = "") -> dict[str, Any]:
    fingerprint = hashlib.sha256(
        f"{issue.rule_id}:{path}:{issue.line}:{issue.column}".encode("utf-8")
    ).hexdigest()
    return {
        "id": uuid.uuid4().hex,
        "rule_id": issue.rule_id,
        "severity": issue.severity.value,
        "title": issue.title,
        "message": issue.message,
        "file_path": path,
        "line": issue.line,
        "column": issue.column,
        "end_line": issue.end_line,
        "end_column": issue.end_column,
        "evidence": _evidence_line(content, issue.line),
        "explanation": (issue.explanation or "")[:2000],
        "impact": (issue.impact or "")[:1000],
        "suggested_fix": (issue.suggested_fix or "")[:1000],
        "best_action": (issue.best_action or "")[:600],
        "solutions": [option.model_dump() for option in (issue.solutions or [])],
        "fingerprint": fingerprint,
    }


def _store_graph(scan_id: str, sources: list[dict[str, str]], findings: list[dict[str, Any]]) -> None:
    """Build and save the repository graph. A graph failure must not lose the scan."""
    try:
        graph = build_repo_graph(sources, findings)
        store.save_repo_graph(scan_id, graph)
    except Exception as exc:
        logger.warning(
            "Repository graph failed for scan %s: %s: %s", scan_id, type(exc).__name__, exc
        )


async def _analyze_source(
    scan_id: str,
    path: str,
    language: str,
    content: str,
    findings: list[dict[str, Any]],
    errors: list[str],
) -> bool:
    try:
        response = await analyze_code(
            AnalyzeRequest(file_path=path, language=language, content=content),
            use_ai=False,
        )
        findings.extend(_finding(path, issue, content) for issue in response.issues)
        return True
    except Exception as exc:  # Keep one bad file from dropping the whole scan.
        errors.append(f"{path}: {type(exc).__name__}")
        return False


async def _download_archive(
    url: str, headers: dict[str, str], deadline: float
) -> tuple[bytes | None, str | None]:
    """Download a source archive with a hard byte cap.

    A tarball of a large repository is not something a serverless function can
    hold safely, so the download stops at MAX_ARCHIVE_BYTES and the scan is
    refused instead of reading a partial archive.
    """
    buffer = bytearray()
    async with httpx.AsyncClient(
        follow_redirects=True, timeout=httpx.Timeout(30, read=60)
    ) as client:
        async with client.stream("GET", url, headers=headers) as response:
            if response.status_code >= 400:
                raise _error_for_response(response, "reading the source archive")
            length = response.headers.get("content-length", "")
            if length.isdigit() and int(length) > MAX_ARCHIVE_BYTES:
                return None, (
                    f"The repository archive is larger than the "
                    f"{MAX_ARCHIVE_BYTES // 1_000_000} MB scan limit."
                )
            async for chunk in response.aiter_bytes():
                buffer.extend(chunk)
                if len(buffer) > MAX_ARCHIVE_BYTES:
                    return None, (
                        f"The repository archive is larger than the "
                        f"{MAX_ARCHIVE_BYTES // 1_000_000} MB scan limit."
                    )
                if time.monotonic() > deadline:
                    return None, "The scan reached its time budget while downloading the archive."
    return bytes(buffer), None


async def _scan_archive(
    user_id: str,
    owner: str,
    repo: str,
    ref: str | None,
    token: str | None,
    scan_id: str,
    fallback_reason: str,
    deadline: float | None = None,
) -> dict[str, Any]:
    """Fetch real source when the REST API quota is exhausted.

    GitHub exposes the same repository tree as a tar archive. This path is
    public-only unless GitHub accepts the supplied authorization header. It is
    never used to invent or cache source locally.
    """
    branch = ref or "HEAD"
    store.set_scan_ref(scan_id, branch)
    url = f"https://codeload.github.com/{quote(owner)}/{quote(repo)}/tar.gz/{quote(branch, safe='')}"
    headers = {"User-Agent": "Codle/0.1"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if deadline is None:
        deadline = time.monotonic() + SCAN_DEADLINE_SECONDS
    try:
        data, limit_reason = await _download_archive(url, headers, deadline)
        if data is None:
            raise GitHubError(
                413, limit_reason or "The repository archive is too large to scan."
            )
        findings: list[dict[str, Any]] = []
        errors: list[str] = [fallback_reason]
        sources: list[dict[str, str]] = []
        analyzed = 0
        skipped = 0
        bytes_read = 0
        truncated = False
        truncation_reason: str | None = None
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            members = sorted(
                (m for m in archive.getmembers() if m.isfile()), key=lambda m: m.name
            )
            for member in members:
                parts = member.name.split("/", 1)
                path = parts[1] if len(parts) == 2 else member.name
                language = _language_for(path)
                if not language or _skip_path(path):
                    continue
                if member.size > MAX_FILE_BYTES:
                    skipped += 1
                    continue
                if analyzed >= MAX_FILES:
                    truncated = True
                    truncation_reason = truncation_reason or f"Stopped after {MAX_FILES} files."
                    continue
                if bytes_read + member.size > MAX_TOTAL_BYTES:
                    truncated = True
                    truncation_reason = truncation_reason or (
                        f"Stopped at the {MAX_TOTAL_BYTES // 1_000_000} MB source budget."
                    )
                    continue
                if time.monotonic() > deadline:
                    truncated = True
                    truncation_reason = truncation_reason or "The scan reached its time budget."
                    break
                handle = archive.extractfile(member)
                if handle is None:
                    skipped += 1
                    continue
                raw = handle.read()
                if b"\x00" in raw:
                    skipped += 1
                    continue
                try:
                    content = raw.decode("utf-8")
                except UnicodeDecodeError:
                    skipped += 1
                    continue
                bytes_read += len(raw)
                sources.append({"path": path, "language": language, "content": content})
                if await _analyze_source(scan_id, path, language, content, findings, errors):
                    analyzed += 1
        store.add_findings(scan_id, findings)
        _store_graph(scan_id, sources, findings)
        store.finish_scan(
            scan_id,
            status="partial" if truncated else "complete",
            file_count=analyzed,
            finding_count=len(findings),
            error="; ".join(errors)[:500] if errors else None,
        )
        result = store.get_scan(user_id, scan_id)
        assert result is not None
        result["errors"] = errors
        result["skipped"] = skipped
        result["tree_truncated"] = bool(truncated)
        result["truncated"] = bool(truncated)
        result["truncation_reason"] = truncation_reason
        result["bytes_read"] = bytes_read
        result["source"] = "github_archive"
        return result
    except GitHubError:
        store.finish_scan(
            scan_id, status="failed", file_count=0, finding_count=0, error="GitHub archive fallback failed."
        )
        raise
    except Exception as exc:
        store.finish_scan(
            scan_id, status="failed", file_count=0, finding_count=0, error=str(exc)[:500]
        )
        raise GitHubError(502, "The repository archive scan failed.") from exc


async def scan_repository(
    user_id: str,
    owner: str,
    repo: str,
    ref: str | None = None,
) -> dict[str, Any]:
    token = connection_token(user_id)
    branch = ref
    scan_id = store.create_scan(user_id, owner, repo, ref)
    deadline = time.monotonic() + SCAN_DEADLINE_SECONDS
    if token is None:
        # An anonymous GitHub API call costs 1 of only 60 requests per hour, so
        # a per-file scan would run out mid-way. The tarball endpoint is not
        # part of that quota and reads the same public source in one request.
        return await _scan_archive(
            user_id,
            owner,
            repo,
            ref,
            None,
            scan_id,
            "No GitHub account is connected; scanned the public source archive.",
            deadline,
        )
    try:
        try:
            repo_info = await _get_json(f"/repos/{quote(owner)}/{quote(repo)}", token)
            branch = ref or repo_info.get("default_branch") or "main"
            store.set_scan_ref(scan_id, branch)
            tree = await _get_json(
                f"/repos/{quote(owner)}/{quote(repo)}/git/trees/{quote(branch, safe='')}?recursive=1",
                token,
            )
        except GitHubError as exc:
            if exc.status_code == 404 and not can_read_private_repos(user_id):
                # GitHub answers 404 for a private repository the token cannot
                # see. Say what to do instead of a generic "not found".
                raise GitHubError(
                    403,
                    "Codle cannot read this repository. If it is private, reconnect "
                    "GitHub and allow the 'repo' scope.",
                ) from exc
            if exc.status_code == 429:
                return await _scan_archive(
                    user_id,
                    owner,
                    repo,
                    branch,
                    token,
                    scan_id,
                    "GitHub API quota was exhausted; scanned the source archive instead.",
                    deadline,
                )
            raise
        tree_items = tree.get("tree", []) or []
        candidates = [
            item
            for item in tree_items
            if item.get("type") == "blob"
            and _language_for(item.get("path", ""))
            and not _skip_path(item.get("path", ""))
        ]
        # Stable order makes a repeated scan reproducible.
        candidates.sort(key=lambda item: item.get("path", ""))
        entries: list[dict[str, Any]] = []
        skipped = 0
        truncated = bool(tree.get("truncated"))
        truncation_reason: str | None = (
            "GitHub returned a truncated file tree, so some files were not listed."
            if truncated
            else None
        )
        for item in candidates:
            size = int(item.get("size") or 0)
            if size > MAX_FILE_BYTES:
                skipped += 1
                continue
            entries.append(item)
        if len(entries) > MAX_FILES:
            skipped += len(entries) - MAX_FILES
            entries = entries[:MAX_FILES]
            truncated = True
            truncation_reason = truncation_reason or f"Stopped after {MAX_FILES} files."
        findings: list[dict[str, Any]] = []
        errors: list[str] = []
        sources: list[dict[str, str]] = []
        analyzed = 0
        bytes_read = 0
        for item in entries:
            if time.monotonic() > deadline:
                truncated = True
                truncation_reason = truncation_reason or (
                    "The scan reached its 240-second time budget."
                )
                break
            path = item["path"]
            language = _language_for(path)
            if not language:
                continue
            size = int(item.get("size") or 0)
            if bytes_read + size > MAX_TOTAL_BYTES:
                truncated = True
                truncation_reason = truncation_reason or (
                    f"Stopped at the {MAX_TOTAL_BYTES // 1_000_000} MB source budget."
                )
                break
            try:
                content = await _fetch_blob(owner, repo, item["sha"], token)
            except GitHubError as exc:
                if exc.status_code == 404:
                    skipped += 1
                    continue
                if exc.status_code in {403, 429}:
                    # Keep the findings of the files already read and report an
                    # honest partial result instead of a failed scan.
                    truncated = True
                    truncation_reason = truncation_reason or exc.detail
                    break
                raise
            except Exception as exc:
                errors.append(f"{path}: {type(exc).__name__}")
                skipped += 1
                continue
            if content is None:
                skipped += 1
                continue
            encoded = content.encode("utf-8")
            if len(encoded) > MAX_FILE_BYTES:
                skipped += 1
                continue
            if bytes_read + len(encoded) > MAX_TOTAL_BYTES:
                truncated = True
                truncation_reason = truncation_reason or (
                    f"Stopped at the {MAX_TOTAL_BYTES // 1_000_000} MB source budget."
                )
                break
            bytes_read += len(encoded)
            sources.append({"path": path, "language": language, "content": content})
            if await _analyze_source(scan_id, path, language, content, findings, errors):
                analyzed += 1
        store.add_findings(scan_id, findings)
        _store_graph(scan_id, sources, findings)
        store.finish_scan(
            scan_id,
            status="partial" if truncated else "complete",
            file_count=analyzed,
            finding_count=len(findings),
            error="; ".join(errors)[:500] if errors else None,
        )
        result = store.get_scan(user_id, scan_id)
        assert result is not None
        result["errors"] = errors
        result["skipped"] = skipped
        result["tree_truncated"] = bool(truncated)
        result["truncated"] = bool(truncated)
        result["truncation_reason"] = truncation_reason
        result["bytes_read"] = bytes_read
        result["source"] = "github_api"
        return result
    except Exception as exc:
        store.finish_scan(
            scan_id, status="failed", file_count=0, finding_count=0, error=str(exc)[:500]
        )
        if isinstance(exc, GitHubError):
            raise
        raise GitHubError(502, "The repository scan failed. The scan was recorded as failed.") from exc


async def fetch_source_file(
    user_id: str, owner: str, repo: str, path: str, ref: str | None = None
) -> dict[str, Any]:
    """Read one repository file for the visual workspace code viewer.

    Uses the connected token when available. Public repositories fall back to
    raw.githubusercontent.com so a quota-limited API does not hide the file.
    Size is capped at 300 KB.
    """
    max_bytes = 300_000
    branch = ref or "HEAD"
    token: str | None = None
    try:
        token = connection_token(user_id)
    except GitHubError:
        token = None
    raw: bytes | None = None
    html_url = f"https://github.com/{quote(owner)}/{quote(repo)}/blob/{quote(branch, safe='')}/{quote(path, safe='/')}"
    api_error: GitHubError | None = None
    if token:
        try:
            data = await _get_json(
                f"/repos/{quote(owner)}/{quote(repo)}/contents/{quote(path, safe='/')}?ref={quote(branch, safe='')}",
                token,
            )
            if isinstance(data, dict) and data.get("type") == "file":
                if data.get("encoding") == "base64" and data.get("content"):
                    raw = base64.b64decode(data["content"])
                html_url = data.get("html_url") or html_url
            elif isinstance(data, list):
                raise GitHubError(400, "That path is a directory, not a file.")
        except (GitHubError, ValueError) as exc:
            api_error = exc if isinstance(exc, GitHubError) else None
    if raw is None:
        url = (
            f"https://raw.githubusercontent.com/{quote(owner)}/{quote(repo)}/"
            f"{quote(branch, safe='')}/{quote(path, safe='/')}"
        )
        try:
            async with httpx.AsyncClient(
                follow_redirects=True, timeout=httpx.Timeout(20, read=30)
            ) as client:
                response = await client.get(url, headers={"User-Agent": "Codle/0.1"})
        except httpx.HTTPError as exc:
            raise GitHubError(502, "GitHub could not be reached to read the file.") from exc
        if response.status_code >= 400:
            if api_error is not None:
                raise api_error
            raise _error_for_response(response, "reading the file")
        raw = response.content
    truncated = len(raw) > max_bytes
    raw = raw[:max_bytes]
    if b"\x00" in raw:
        raise GitHubError(415, "That file is binary and cannot be shown here.")
    content = raw.decode("utf-8", errors="replace")
    return {
        "path": path,
        "content": content,
        "size": len(content.encode("utf-8", "replace")),
        "truncated": truncated,
        "html_url": html_url,
        "language": _language_for(path) or "",
    }
