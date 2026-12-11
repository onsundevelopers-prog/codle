from fastapi import APIRouter, Header, HTTPException, Request

from app.ai_provider import resolve_ai
from app.analysis.fix_verify import verify_content
from app.analysis.repair import repair_broken_fix
from app.analysis.service import analyze_code
from app.auth.service import decode_token, get_user
from app.config import settings
from app.models import (
    AnalyzeRequest,
    AnalyzeResponse,
    RepairRequest,
    RepairResponse,
    UserProfile,
    VerifyRequest,
    VerifyResponse,
)
from app.rate_limit import check_analyze_limits

router = APIRouter(prefix="/analyze", tags=["analyze"])


def _resolve_user(authorization: str = Header(default="")) -> UserProfile:
    if not authorization.startswith("Bearer "):
        if settings.allow_dev_analyze and settings.env == "development":
            return UserProfile(id="dev", email="dev@codle.dev", name="Dev User")
        raise HTTPException(status_code=401, detail="Missing token")

    token = authorization[7:]
    user_id = decode_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = get_user(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


@router.post("", response_model=AnalyzeResponse)
async def analyze(
    request: AnalyzeRequest,
    http_request: Request,
    authorization: str = Header(default=""),
):
    user = _resolve_user(authorization)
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
    authorization: str = Header(default=""),
):
    """When Accept breaks the file, generate a verified working repair
    (may add imports / define missing vars / fix DB config) — no user click."""
    user = _resolve_user(authorization)
    ai = await resolve_ai(None if user.id == "dev" else user.id)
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
