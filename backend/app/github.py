"""GitHub OAuth, authorized repository access and real repository scans."""

from __future__ import annotations

import base64
import hashlib
import io
import secrets
import tarfile
import uuid
from typing import Any
from urllib.parse import quote, urlencode, urlparse

import httpx
from cryptography.fernet import Fernet

from app import store
from app.analysis.service import analyze_code
from app.config import settings
from app.crypto import SecretError, decrypt_secret, encrypt_secret
from app.models import AnalyzeRequest

GITHUB_API = "https://api.github.com"
GITHUB_AUTHORIZE = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN = "https://github.com/login/oauth/access_token"
MAX_FILES = 40
MAX_FILE_BYTES = 150_000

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
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _fernet() -> Fernet:
    key = base64.urlsafe_b64encode(
        hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
    )
    return Fernet(key)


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


def _raise_for_github(response: httpx.Response, action: str) -> None:
    if response.status_code == 401:
        raise GitHubError(401, "GitHub rejected the authorization. Connect GitHub again.")
    remaining = response.headers.get("x-ratelimit-remaining")
    if response.status_code == 429 or (response.status_code == 403 and remaining == "0"):
        reset = response.headers.get("x-ratelimit-reset", "")
        suffix = f" Reset at Unix time {reset}." if reset else ""
        raise GitHubError(429, f"GitHub rate limit reached while {action}.{suffix}")
    if response.status_code == 404:
        raise GitHubError(404, f"GitHub could not find the repository or {action}.")
    if response.status_code >= 400:
        text = response.text[:200].replace("\n", " ")
        raise GitHubError(502, f"GitHub returned HTTP {response.status_code} while {action}: {text}")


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
    store.save_github_connection(
        user_id,
        github_id=user["id"],
        login=user["login"],
        token_encrypted=encrypt_token(token),
        scopes=scope,
    )
    return user_id, user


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
    if origin in allowed:
        return origin
    if not is_production:
        host = (urlparse(origin).hostname or "").lower()
        if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(PREVIEW_SUFFIXES):
            return origin
    return None


def normalize_origin(value: str | None) -> str | None:
    """Accept only a bare http(s) origin such as https://host.example."""
    if not value:
        return None
    value = value.strip()
    if len(value) > 200:
        return None
    try:
        parsed = urlparse(value)
    except ValueError:
        return None
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return None
    if parsed.path not in {"", "/"} or parsed.params or parsed.query or parsed.fragment:
        return None
    return f"{parsed.scheme}://{parsed.netloc}"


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
        any(p in {"node_modules", "vendor", "dist", "build", ".git", "__pycache__"} for p in parts)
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


def _finding(path: str, issue: Any) -> dict[str, Any]:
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
        "fingerprint": fingerprint,
    }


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
        findings.extend(_finding(path, issue) for issue in response.issues)
        return True
    except Exception as exc:  # Keep one bad file from dropping the whole scan.
        errors.append(f"{path}: {type(exc).__name__}")
        return False


async def _scan_archive(
    user_id: str,
    owner: str,
    repo: str,
    ref: str | None,
    token: str | None,
    scan_id: str,
    fallback_reason: str,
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
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=90) as client:
            response = await client.get(url, headers=headers)
        if response.status_code >= 400:
            raise GitHubError(
                429,
                f"GitHub API quota is exhausted and the source archive returned HTTP {response.status_code}.",
            )
        findings: list[dict[str, Any]] = []
        errors: list[str] = [fallback_reason]
        analyzed = 0
        skipped = 0
        with tarfile.open(fileobj=io.BytesIO(response.content), mode="r:gz") as archive:
            for member in archive:
                if not member.isfile() or member.size > MAX_FILE_BYTES:
                    skipped += 1
                    continue
                parts = member.name.split("/", 1)
                path = parts[1] if len(parts) == 2 else member.name
                language = _language_for(path)
                if not language or _skip_path(path):
                    skipped += 1
                    continue
                if analyzed >= MAX_FILES:
                    skipped += 1
                    continue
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
                if await _analyze_source(scan_id, path, language, content, findings, errors):
                    analyzed += 1
        store.add_findings(scan_id, findings)
        store.finish_scan(
            scan_id,
            status="complete",
            file_count=analyzed,
            finding_count=len(findings),
            error="; ".join(errors)[:500],
        )
        result = store.get_scan(user_id, scan_id)
        assert result is not None
        result["errors"] = errors
        result["skipped"] = skipped
        result["tree_truncated"] = False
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
            if exc.status_code == 429:
                return await _scan_archive(
                    user_id,
                    owner,
                    repo,
                    branch,
                    token,
                    scan_id,
                    "GitHub API quota was exhausted; scanned the source archive instead.",
                )
            raise
        entries = [
            item
            for item in tree.get("tree", [])
            if item.get("type") == "blob"
            and item.get("size", 0) <= MAX_FILE_BYTES
            and _language_for(item.get("path", ""))
            and not _skip_path(item.get("path", ""))
        ]
        entries = entries[:MAX_FILES]
        findings: list[dict[str, Any]] = []
        errors: list[str] = []
        analyzed = 0
        for item in entries:
            path = item["path"]
            language = _language_for(path)
            if not language:
                continue
            try:
                content = await _fetch_blob(owner, repo, item["sha"], token)
                if content is None:
                    continue
                if await _analyze_source(scan_id, path, language, content, findings, errors):
                    analyzed += 1
            except GitHubError:
                raise
            except Exception as exc:
                errors.append(f"{path}: {type(exc).__name__}")
        store.add_findings(scan_id, findings)
        store.finish_scan(
            scan_id,
            status="complete",
            file_count=analyzed,
            finding_count=len(findings),
            error="; ".join(errors)[:500] if errors else None,
        )
        result = store.get_scan(user_id, scan_id)
        assert result is not None
        result["errors"] = errors
        result["skipped"] = max(0, len(tree.get("tree", [])) - len(entries))
        result["tree_truncated"] = bool(tree.get("truncated"))
        result["source"] = "github_api"
        return result
    except Exception as exc:
        store.finish_scan(
            scan_id, status="failed", file_count=0, finding_count=0, error=str(exc)[:500]
        )
        if isinstance(exc, GitHubError):
            raise
        raise GitHubError(502, "The repository scan failed. The scan was recorded as failed.") from exc
