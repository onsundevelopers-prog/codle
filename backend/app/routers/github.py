"""GitHub identity, authorized repositories, scans and scan history."""

from __future__ import annotations

import re
import time
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse

from app import github, store
from app.auth.service import create_access_token
from app.config import settings
from app.models import AuthResponse, GitHubScanRequest, UserProfile
from app.rate_limit import check_github_scan_limits, client_ip
from app.routers.auth import get_current_user

router = APIRouter(prefix="/github", tags=["github"])
_NAME = re.compile(r"^[A-Za-z0-9_.-]+$")
_CALLBACK_PATH = "/api/v1/github/callback"


def _github_error(exc: github.GitHubError) -> HTTPException:
    headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
    return HTTPException(status_code=exc.status_code, detail=exc.detail, headers=headers)


# Per-instance limits for the two unauthenticated GitHub endpoints. They stop a
# script from minting device codes or hammering GitHub's token endpoint.
_local_hits: dict[str, list[float]] = {}


def _check_local_limit(
    bucket: str, key: str, *, limit: int, window: float, detail: str
) -> None:
    now = time.monotonic()
    name = f"{bucket}:{key}"
    hits = [t for t in _local_hits.get(name, []) if now - t < window]
    if len(hits) >= limit:
        raise HTTPException(
            status_code=429, detail=detail, headers={"Retry-After": "60"}
        )
    hits.append(now)
    if len(_local_hits) > 5000:
        _local_hits.clear()
    _local_hits[name] = hits


def _allowed_origins() -> set[str]:
    allowed = set(settings.cors_origin_list)
    web = github.normalize_origin(settings.web_url)
    if web:
        allowed.add(web)
    return allowed


def _redirect_uri(origin: str | None) -> str:
    if origin:
        return f"{origin.rstrip('/')}{_CALLBACK_PATH}"
    return settings.github_redirect_uri


def _auth_payload(user, github_user: dict) -> dict:
    return {
        "access_token": create_access_token(user.id),
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "picture": user.picture,
            "plan": user.plan,
            "github_login": github_user["login"],
        },
    }


_DEVICE_MIN_INTERVAL = 5.0
_device_last_poll: dict[str, float] = {}


@router.get("/start")
async def oauth_start(origin: str | None = Query(default=None)) -> dict:
    # The browser sends the origin it is actually served from. The backend
    # redirects back to that same origin after GitHub, so a preview link that
    # is only valid on one host is not replaced by a different host.
    safe_origin = github.resolve_origin(
        origin, _allowed_origins(), is_production=settings.is_production
    )
    state = github.new_state(safe_origin)
    try:
        url = github.oauth_authorize_url(state, _redirect_uri(safe_origin))
    except github.GitHubError as exc:
        raise _github_error(exc) from exc
    return {"authorize_url": url, "state": state, "redirect_uri": _redirect_uri(safe_origin)}


@router.get("/callback")
async def oauth_callback(
    request: Request,
    code: str = Query(min_length=1),
    state: str = Query(min_length=1),
):
    found, origin = github.consume_state(state)
    if not found:
        raise HTTPException(status_code=400, detail="Invalid or expired GitHub OAuth state.")
    try:
        user_id, github_user = await github.connect_account(code, _redirect_uri(origin))
    except github.GitHubError as exc:
        raise _github_error(exc) from exc
    user = store.get_user(user_id)
    if not user:
        raise HTTPException(status_code=500, detail="The GitHub account could not be saved.")
    payload = _auth_payload(user, github_user)
    # Browser navigation receives a redirect with the session in the URL fragment.
    # API clients can request JSON explicitly. The fragment is not sent to a server.
    if "application/json" in request.headers.get("accept", ""):
        return AuthResponse(**payload)
    base = (origin or settings.web_url).rstrip("/")
    target = (
        f"{base}/auth/callback"
        f"#access_token={quote(payload['access_token'], safe='')}"
        f"&github_login={quote(github_user['login'], safe='')}"
    )
    return RedirectResponse(target, status_code=302)


@router.get("/device/start")
async def device_start(request: Request) -> dict:
    """Return a short code for github.com/login/device. No redirect back to
    this app, so a private preview host cannot answer a 403."""
    _check_local_limit(
        "device-start",
        client_ip(request),
        limit=30,
        window=600,
        detail="Too many GitHub sign-in attempts. Wait a few minutes and try again.",
    )
    try:
        return await github.device_start()
    except github.GitHubError as exc:
        raise _github_error(exc) from exc


@router.get("/device/poll")
async def device_poll(
    request: Request, device_code: str = Query(min_length=10, max_length=200)
) -> dict:
    # Key the poll cap by device code, not by IP: behind Vercel every request
    # can share one proxy address, and a per-IP cap would block real users.
    _check_local_limit(
        "device-poll",
        device_code,
        limit=300,
        window=600,
        detail="Too many GitHub sign-in polls. Wait a minute and try again.",
    )
    now = time.monotonic()
    last = _device_last_poll.get(device_code)
    if last is not None and now - last < _DEVICE_MIN_INTERVAL:
        return {"status": "pending"}
    if len(_device_last_poll) > 512:
        _device_last_poll.clear()
    _device_last_poll[device_code] = now
    try:
        payload = await github.device_poll(device_code)
    except github.GitHubError as exc:
        raise _github_error(exc) from exc
    error = payload.get("error")
    if error in {"authorization_pending", "slow_down"}:
        return {"status": "pending"}
    if error:
        raise HTTPException(
            status_code=400,
            detail=payload.get("error_description") or f"GitHub sign-in failed: {error}",
        )
    token = payload.get("access_token")
    if not token:
        raise HTTPException(status_code=502, detail="GitHub did not return an access token.")
    user_id, github_user = await github.sign_in_with_token(token, payload.get("scope", ""))
    user = store.get_user(user_id)
    if not user:
        raise HTTPException(status_code=500, detail="The GitHub account could not be saved.")
    return {"status": "ok", **_auth_payload(user, github_user)}


@router.get("/status")
async def github_status(user: UserProfile = Depends(get_current_user)) -> dict:
    connection = store.get_github_connection(user.id)
    return {
        "connected": bool(connection),
        "login": connection["login"] if connection else None,
        "scopes": connection["scopes"] if connection else None,
    }


@router.post("/disconnect", status_code=204)
async def disconnect(user: UserProfile = Depends(get_current_user)) -> None:
    """Remove the stored GitHub grant. A repeated request is safe.

    The stored row is deleted first, so a GitHub outage cannot leave the user
    connected against their will. Revocation of the GitHub token is best effort
    and never turns a successful disconnect into an error.
    """
    token: str | None = None
    try:
        token = github.connection_token(user.id)
    except github.GitHubError:
        token = None
    store.delete_github_connection(user.id)
    if token:
        await github.revoke_token(token)
    return None


@router.get("/repos")
async def repositories(user: UserProfile = Depends(get_current_user)) -> dict:
    try:
        repos = await github.list_repositories(user.id)
    except github.GitHubError as exc:
        raise _github_error(exc) from exc
    return {"repositories": repos}


@router.post("/scan")
async def scan(
    body: GitHubScanRequest,
    request: Request,
    user: UserProfile = Depends(get_current_user),
) -> dict:
    check_github_scan_limits(request, user.id)
    if not _NAME.match(body.owner) or not _NAME.match(body.repo):
        raise HTTPException(status_code=400, detail="Owner and repository names are invalid.")
    try:
        return await github.scan_repository(user.id, body.owner, body.repo, body.ref)
    except github.GitHubError as exc:
        raise _github_error(exc) from exc


@router.get("/scans")
async def scans(user: UserProfile = Depends(get_current_user)) -> dict:
    return {"scans": store.list_scans(user.id)}


@router.get("/scans/{scan_id}")
async def scan_detail(scan_id: str, user: UserProfile = Depends(get_current_user)) -> dict:
    result = store.get_scan(user.id, scan_id)
    if not result:
        raise HTTPException(status_code=404, detail="Scan not found.")
    return result
