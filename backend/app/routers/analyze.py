from fastapi import APIRouter, Header, HTTPException, Request

from app.analysis.service import analyze_code
from app.auth.service import decode_token, get_user
from app.config import settings
from app.models import AnalyzeRequest, AnalyzeResponse, UserProfile
from app.rate_limit import check_analyze_limits

router = APIRouter(prefix="/analyze", tags=["analyze"])


def _resolve_user(authorization: str = Header(default="")) -> UserProfile:
    if not authorization.startswith("Bearer "):
        if settings.env == "development":
            return UserProfile(id="dev", email="dev@codle.dev", name="Dev User")
        raise HTTPException(status_code=401, detail="Missing token")

    token = authorization[7:]
    if token == "dev-mock-token" and settings.env == "development":
        return UserProfile(id="dev", email="dev@codle.dev", name="Dev User")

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
    want_ai = user.plan in ("pro", "team") or settings.env == "development"
    use_ai = check_analyze_limits(http_request, user.id, want_ai=want_ai)
    return await analyze_code(request, use_ai=use_ai)
