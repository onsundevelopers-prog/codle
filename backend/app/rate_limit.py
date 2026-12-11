"""In-memory sliding-window rate limits (per IP and per authenticated user).

Rules analysis stays generous. AI calls are capped separately so Gemini spend
cannot run away on a public deploy. Swap for Redis later without changing callers.
"""

from __future__ import annotations

import os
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

    def check_and_commit(
        self, keys, *, limit: int, window_seconds: int
    ) -> bool:
        """Atomically check and record a hit for every key.

        Returns True only when every key is under its limit; then all keys
        are recorded. Returns False without recording when any key is full.
        """
        now = time.monotonic()
        cutoff = now - window_seconds
        keys = tuple(keys)
        with self._lock:
            # Bound memory: drop buckets that have drained.
            if len(self._hits) > 10000:
                self._hits = defaultdict(
                    deque, {k: v for k, v in self._hits.items() if v}
                )
            buckets = []
            for key in keys:
                bucket = self._hits[key]
                self._prune(bucket, cutoff)
                if len(bucket) >= limit:
                    return False
                buckets.append(bucket)
            for bucket in buckets:
                bucket.append(now)
            return True


_limiter = SlidingWindowLimiter()


def client_ip(request: Request) -> str:
    # Only trust X-Forwarded-For behind a proxy we control. Otherwise a
    # client can spoof the header and evade per-IP limits. Vercel overwrites
    # the header, so the platform deployment is trusted automatically.
    if settings.trusted_proxy or os.getenv("VERCEL"):
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def check_device_limits(
    bucket: str, key: str, *, limit: int, window_seconds: int, detail: str
) -> None:
    """Cap an unauthenticated endpoint per key (a client IP or a device code)."""
    if not _limiter.check_and_commit(
        (f"{bucket}:{key}",), limit=limit, window_seconds=window_seconds
    ):
        raise HTTPException(
            status_code=429, detail=detail, headers={"Retry-After": "60"}
        )


def check_ai_test_limits(request: Request, user_id: str) -> None:
    """Cap paid provider probe calls (POST /ai/test) per user and per IP."""
    ip = client_ip(request)
    keys = (f"ai-test:ip:{ip}", f"ai-test:user:{user_id}")
    if not _limiter.check_and_commit(keys, limit=20, window_seconds=3600):
        raise HTTPException(
            status_code=429,
            detail="AI connection test limit reached. Try again in an hour.",
            headers={"Retry-After": "60"},
        )


def check_github_scan_limits(request: Request, user_id: str) -> None:
    """Cap repository scans separately from ordinary analyze requests."""
    ip = client_ip(request)
    keys = (f"github-scan:ip:{ip}", f"github-scan:user:{user_id}")
    if not _limiter.check_and_commit(keys, limit=30, window_seconds=3600):
        raise HTTPException(
            status_code=429,
            detail="GitHub scan limit reached. Try again later.",
            headers={"Retry-After": "60"},
        )


def check_analyze_limits(request: Request, user_id: str, *, want_ai: bool) -> bool:
    """Enforce request + AI caps. Returns whether AI is allowed for this call.

    Raises HTTP 429 if the overall analyze request budget is exhausted.
    If AI budget is exhausted, returns False so rules-only analysis still runs.
    """
    ip = client_ip(request)
    req_keys = (f"req:ip:{ip}", f"req:user:{user_id}")
    window = 3600

    if not _limiter.check_and_commit(
        req_keys,
        limit=settings.rate_limit_requests_per_hour,
        window_seconds=window,
    ):
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded for analyze requests. Try again later.",
            headers={"Retry-After": "60"},
        )

    if not want_ai:
        return False

    ai_keys = (f"ai:ip:{ip}", f"ai:user:{user_id}")
    if not _limiter.check_and_commit(
        ai_keys,
        limit=settings.rate_limit_ai_per_hour,
        window_seconds=window,
    ):
        return False
    return True
