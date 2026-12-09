"""GitHub identity, authorized repositories, scans and scan history."""

from __future__ import annotations

import re
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse

from app import github, store
from app.auth.service import create_access_token
from app.config import settings
from app.models import AuthResponse, GitHubScanRequest, UserProfile
from app.rate_limit import check_github_scan_limits
from app.routers.auth import get_current_user

router = APIRouter(prefix="/github", tags=["github"])
_NAME = re.compile(r"^[A-Za-z0-9_.-]+$")


def _github_error(exc: github.GitHubError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.detail)


@router.get("/start")
async def oauth_start() -> dict:
    state = github.new_state()
    try:
        url = github.oauth_authorize_url(state)
    except github.GitHubError as exc:
        raise _github_error(exc) from exc
    return {"authorize_url": url, "state": state}


@router.get("/callback")
async def oauth_callback(
    request: Request,
    code: str = Query(min_length=1),
    state: str = Query(min_length=1),
):
    if not github.consume_state(state):
        raise HTTPException(status_code=400, detail="Invalid or expired GitHub OAuth state.")
    try:
        user_id, github_user = await github.connect_account(code)
    except github.GitHubError as exc:
        raise _github_error(exc) from exc
    user = store.get_user(user_id)
    if not user:
        raise HTTPException(status_code=500, detail="The GitHub account could not be saved.")
    token = create_access_token(user.id)
    profile = {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "picture": user.picture,
        "plan": user.plan,
        "github_login": github_user["login"],
    }
    # Browser navigation receives a redirect with the session in the URL fragment.
    # API clients can request JSON explicitly. The fragment is not sent to a server.
    if "application/json" in request.headers.get("accept", ""):
        return AuthResponse(access_token=token, user=profile)
    target = (
        f"{settings.web_url.rstrip('/')}/auth/callback"
        f"#access_token={quote(token, safe='')}"
        f"&github_login={quote(github_user['login'], safe='')}"
    )
    return RedirectResponse(target, status_code=302)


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
    """Remove the stored GitHub grant. A repeated request is safe."""
    store.delete_github_connection(user.id)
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
