from fastapi import APIRouter, Header, HTTPException, Request

from app.ai_provider import resolve_ai
from app.analysis.fix_verify import verify_content
from app.analysis.repair import repair_broken_fix
from app.analysis.service import analyze_code
from app.config import settings
from app.local_auth import LOCAL_USER_ID, resolve_request_user
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    RepairRequest,
    RepairResponse,
    VerifyRequest,
    VerifyResponse,
)
from app.rate_limit import check_analyze_limits

router = APIRouter(prefix="/analyze", tags=["analyze"])


def _resolve_user(authorization: str = Header(default="")):
    return resolve_request_user(authorization)


@router.post("", response_model=AnalyzeResponse)
async def analyze(
    request: AnalyzeRequest,
    http_request: Request,
    authorization: str = Header(default=""),
):
    user = _resolve_user(authorization)
    if settings.local_mode and user.id == LOCAL_USER_ID:
        # Desktop rule checks must be fast and must never spend AI tokens on
        # every file. The assistant has its own explicit endpoint.
        check_analyze_limits(http_request, user.id, want_ai=False)
        return await analyze_code(request, use_ai=False, ai=None)
    ai = await resolve_ai(None if user.id == "dev" else user.id)
    plan_allows_ai = user.plan in ("pro", "team") or settings.env == "development"
    # A user's own key or a local model does not depend on the Codle plan.
    want_ai = plan_allows_ai or (ai is not None and ai.source == "user")
    use_ai = check_analyze_limits(http_request, user.id, want_ai=want_ai)
    return await analyze_code(request, use_ai=use_ai, ai=ai)


@router.post("/verify", response_model=VerifyResponse)
async def verify(
    request: VerifyRequest,
    authorization: str = Header(default=""),
):
    """Post-apply syntax check — the extension calls this right after Accept
    to confirm the edit didn't break the file (and rolls back if it did)."""
    _resolve_user(authorization)
    valid, error = verify_content(request.content, request.language)
    return VerifyResponse(valid=valid, error=error)


@router.post("/repair", response_model=RepairResponse)
async def repair(
    request: RepairRequest,
    http_request: Request,
    authorization: str = Header(default=""),
):
    """When Accept breaks the file, generate a verified working repair
    (may add imports / define missing vars / fix DB config) — no user click."""
    user = _resolve_user(authorization)
    ai = await resolve_ai(None if user.id == "dev" else user.id)
    # Repair can call a paid provider. It shares the analyze budget, and a free
    # hosted user without their own key gets the deterministic repair path only.
    plan_allows_ai = user.plan in ("pro", "team") or settings.env == "development"
    want_ai = plan_allows_ai or (ai is not None and ai.source == "user")
    if not check_analyze_limits(http_request, user.id, want_ai=want_ai):
        ai = None
    elif not want_ai:
        ai = None
    result = await repair_broken_fix(
        content=request.content,
        language=request.language,
        line=request.line,
        line_end=request.end_line,
        title=request.title,
        message=request.message,
        failed_fix=request.failed_fix,
        error=request.error,
        ai=ai,
    )
    if not result:
        return RepairResponse()
    fix_code, start, stop = result
    return RepairResponse(fix_code=fix_code, line=start, end_line=stop)
