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
    DemoAnalyzeRequest,
    RepairRequest,
    RepairResponse,
    VerifyRequest,
    VerifyResponse,
)
from app.rate_limit import check_analyze_limits, check_device_limits, client_ip

router = APIRouter(prefix="/analyze", tags=["analyze"])

# Public demo limits. The rules are cheap (a few ms), but the endpoint needs
# a hard bound so a script cannot use it as free compute.
DEMO_MAX_CHARS = 20_000
DEMO_MAX_LINES = 500
DEMO_HOURLY_LIMIT = 60
DEMO_LANGUAGE_EXT = {
    "python": "py",
    "javascript": "js",
    "typescript": "ts",
    "html": "html",
    "css": "css",
    "json": "json",
}


def _resolve_user(authorization: str = Header(default="")):
    return resolve_request_user(authorization)


@router.post("/demo", response_model=AnalyzeResponse)
async def analyze_demo(request: DemoAnalyzeRequest, http_request: Request):
    """Run rules only on a pasted snippet. No sign-in, no AI, no storage."""
    language = request.language.strip().lower()
    ext = DEMO_LANGUAGE_EXT.get(language)
    if not ext:
        raise HTTPException(
            status_code=422,
            detail="The demo supports Python, JavaScript, TypeScript, HTML, CSS and JSON.",
        )
    content = request.content
    if len(content) > DEMO_MAX_CHARS:
        raise HTTPException(
            status_code=422,
            detail=f"The demo accepts up to {DEMO_MAX_CHARS:,} characters per check.",
        )
    if content.count("\n") + 1 > DEMO_MAX_LINES:
        raise HTTPException(
            status_code=422,
            detail=f"The demo accepts up to {DEMO_MAX_LINES} lines per check.",
        )
    check_device_limits(
        "demo-analyze",
        client_ip(http_request),
        limit=DEMO_HOURLY_LIMIT,
        window_seconds=3600,
        detail=(
            f"Demo limit reached ({DEMO_HOURLY_LIMIT} checks per hour). "
            "Try again later, or download Codle to run checks locally."
        ),
    )
    analyze_request = AnalyzeRequest(
        file_path=f"demo.{ext}",
        language=language,
        content=content,
    )
    return await analyze_code(analyze_request, use_ai=False, ai=None)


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
