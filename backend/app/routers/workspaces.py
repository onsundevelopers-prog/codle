"""Visual repository workspace routes.

All routes require a signed-in user, the desktop local token, or the
development bypass (development only). Workspace updates use optimistic
versioning so two tabs cannot overwrite each other.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse

from app import store, workspace, workspace_proposals
from app.local_auth import resolve_request_user
from app.models import (
    LocalWorkspaceCreateRequest,
    UserProfile,
    WorkspaceApplyRequest,
    WorkspaceCreateRequest,
    WorkspaceProposalRequest,
    WorkspaceRescanRequest,
    WorkspaceUpdateRequest,
)
from app.rate_limit import check_analyze_limits

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


def current_user(authorization: str = Header(default="")) -> UserProfile:
    return resolve_request_user(authorization)


@router.get("")
async def list_workspaces(user: UserProfile = Depends(current_user)):
    return {"workspaces": workspace.list_workspaces(user.id)}


@router.post("")
async def create_workspace(
    body: WorkspaceCreateRequest,
    user: UserProfile = Depends(current_user),
):
    return workspace.create_workspace_from_scan(user.id, body.scan_id, body.name)


@router.post("/local")
async def create_local_workspace(
    body: LocalWorkspaceCreateRequest,
    user: UserProfile = Depends(current_user),
):
    return workspace.create_local_workspace(user.id, body.root_path, body.name)


@router.get("/{workspace_id}")
async def get_workspace(
    workspace_id: str,
    user: UserProfile = Depends(current_user),
):
    return workspace.get_workspace_payload(user.id, workspace_id)


@router.put("/{workspace_id}")
async def update_workspace(
    workspace_id: str,
    body: WorkspaceUpdateRequest,
    user: UserProfile = Depends(current_user),
):
    # Rough document limit before JSON parsing of individual cards happens in
    # the service. 30 boards * 400 cards stays far below this in normal use.
    if len(body.boards) > 30:
        raise HTTPException(status_code=422, detail="A map can have at most 30 boards.")
    return workspace.update_workspace(
        user.id,
        workspace_id,
        expected_version=body.expected_version,
        title=body.title,
        boards=body.boards,
        removed=body.removed,
    )


@router.delete("/{workspace_id}")
async def delete_workspace(
    workspace_id: str,
    user: UserProfile = Depends(current_user),
):
    workspace.delete_workspace(user.id, workspace_id)
    return {"deleted": True}


@router.post("/{workspace_id}/rescan")
async def rescan_workspace(
    workspace_id: str,
    request: Request,
    body: WorkspaceRescanRequest | None = None,
    user: UserProfile = Depends(current_user),
):
    # Raises 429 when the hourly request budget is spent. Rescans never use AI.
    check_analyze_limits(request, user.id, want_ai=False)
    ws = store.get_workspace(user.id, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    if body and body.ref and ws.get("source") != "local":
        # A rescan follows the branch saved on the workspace. Changing the
        # branch needs a new scan so the map and the source stay in step.
        raise HTTPException(
            status_code=400,
            detail="This map follows its saved branch. Run a new scan to change the branch.",
        )
    return await workspace.rescan_workspace(user.id, workspace_id)


@router.post("/{workspace_id}/proposals")
async def create_proposal(
    workspace_id: str,
    body: WorkspaceProposalRequest,
    request: Request,
    user: UserProfile = Depends(current_user),
):
    allow_ai = check_analyze_limits(request, user.id, want_ai=True)
    return await workspace_proposals.generate_proposal(
        user.id, workspace_id, body, allow_ai_budget=allow_ai
    )


@router.get("/{workspace_id}/proposals")
async def list_proposals(
    workspace_id: str,
    user: UserProfile = Depends(current_user),
):
    ws = store.get_workspace(user.id, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return {"proposals": store.list_proposals(user.id, workspace_id)}


@router.get("/{workspace_id}/proposals/{proposal_id}")
async def get_proposal(
    workspace_id: str,
    proposal_id: str,
    user: UserProfile = Depends(current_user),
):
    proposal = store.get_proposal(user.id, workspace_id, proposal_id)
    if not proposal:
        raise HTTPException(status_code=404, detail="Proposal not found.")
    return {"proposal": proposal}


@router.post("/{workspace_id}/proposals/{proposal_id}/apply")
async def apply_proposal(
    workspace_id: str,
    proposal_id: str,
    body: WorkspaceApplyRequest,
    user: UserProfile = Depends(current_user),
):
    return await workspace_proposals.apply_proposal(
        user.id, workspace_id, proposal_id, confirm=body.confirm
    )


@router.get("/{workspace_id}/proposals/{proposal_id}/patch")
async def download_proposal_patch(
    workspace_id: str,
    proposal_id: str,
    user: UserProfile = Depends(current_user),
):
    patch = workspace_proposals.proposal_patch(user.id, workspace_id, proposal_id)
    return PlainTextResponse(
        content=patch,
        media_type="text/x-patch",
        headers={"Content-Disposition": f'attachment; filename="codle-{proposal_id[:8]}.patch"'},
    )


@router.get("/{workspace_id}/source")
async def get_source(
    workspace_id: str,
    path: str = Query(min_length=1, max_length=500),
    line: int | None = Query(default=None, ge=1),
    user: UserProfile = Depends(current_user),
):
    return await workspace.read_workspace_source(user.id, workspace_id, path, line)
