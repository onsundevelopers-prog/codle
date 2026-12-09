"""In-memory sliding-window rate limits (per IP and per authenticated user).

Rules analysis stays generous. AI calls are capped separately so Gemini spend
cannot run away on a public deploy. Swap for Redis later without changing callers.
"""

from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request

from app.config import settings


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _prune(self, bucket: deque[float], cutoff: float) -> None:
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

    def would_allow(self, key: str, *, limit: int, window_seconds: int) -> bool:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            self._prune(bucket, cutoff)
            return len(bucket) < limit

    def commit(self, key: str, *, limit: int, window_seconds: int) -> bool:
        """Record a hit if under limit. Returns True if recorded."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            self._prune(bucket, cutoff)
            if len(bucket) >= limit:
                return False
            bucket.append(now)
            return True


_limiter = SlidingWindowLimiter()


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def check_github_scan_limits(request: Request, user_id: str) -> None:
    """Cap repository scans separately from ordinary analyze requests."""
    ip = client_ip(request)
    for key in (f"github-scan:ip:{ip}", f"github-scan:user:{user_id}"):
        if not _limiter.would_allow(key, limit=30, window_seconds=3600):
            raise HTTPException(
                status_code=429,
                detail="GitHub scan limit reached. Try again later.",
                headers={"Retry-After": "60"},
            )
    for key in (f"github-scan:ip:{ip}", f"github-scan:user:{user_id}"):
        _limiter.commit(key, limit=30, window_seconds=3600)


def check_analyze_limits(request: Request, user_id: str, *, want_ai: bool) -> bool:
    """Enforce request + AI caps. Returns whether AI is allowed for this call.

    Raises HTTP 429 if the overall analyze request budget is exhausted.
    If AI budget is exhausted, returns False so rules-only analysis still runs.
    """
    ip = client_ip(request)
    req_keys = (f"req:ip:{ip}", f"req:user:{user_id}")
    window = 3600

    for key in req_keys:
        if not _limiter.would_allow(
            key,
            limit=settings.rate_limit_requests_per_hour,
            window_seconds=window,
        ):
            raise HTTPException(
                status_code=429,
                detail="Rate limit exceeded for analyze requests. Try again later.",
                headers={"Retry-After": "60"},
            )

    for key in req_keys:
        _limiter.commit(
            key,
            limit=settings.rate_limit_requests_per_hour,
            window_seconds=window,
        )

    if not want_ai:
        return False

    ai_keys = (f"ai:ip:{ip}", f"ai:user:{user_id}")
    for key in ai_keys:
        if not _limiter.would_allow(
            key,
            limit=settings.rate_limit_ai_per_hour,
            window_seconds=window,
        ):
            return False

    for key in ai_keys:
        _limiter.commit(
            key,
            limit=settings.rate_limit_ai_per_hour,
            window_seconds=window,
        )
    return True
