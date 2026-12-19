import logging
from urllib.parse import urlparse

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import store
from app.config import settings
from app.routers import ai, analyze, assistant, auth, github, schema, status, workspaces
from app.workspace import WorkspaceError

logger = logging.getLogger("codle.api")

SETUP_DETAIL = (
    "Codle is not configured for production yet. Open /api/v1/status to see "
    "the missing settings."
)


class SetupError(RuntimeError):
    """A production setting is missing or unsafe."""


def _is_local_url(value: str) -> bool:
    host = (urlparse(value).hostname or "").lower()
    return host in {"localhost", "127.0.0.1", "::1", "0.0.0.0"} or host.endswith(
        ".localhost"
    )


def _check_production_config() -> list[str]:
    """Return the CORS allowlist, or raise when production is incomplete."""
    origins = settings.cors_origin_list
    if not origins:
        raise SetupError(
            "CODLE_CORS_ORIGINS must be set to a comma-separated allowlist in production"
        )
    if "*" in origins:
        raise SetupError("CODLE_CORS_ORIGINS must not contain a wildcard in production")
    if not settings.secret_key or settings.secret_key == "dev-secret-change-me":
        raise SetupError(
            "CODLE_SECRET_KEY must be set to a non-default value in production"
        )
    if len(settings.secret_key) < 32:
        raise SetupError(
            "CODLE_SECRET_KEY must be at least 32 characters in production "
            "(openssl rand -hex 32)"
        )
    if settings.allow_dev_analyze:
        raise SetupError("CODLE_ALLOW_DEV_ANALYZE must be false in production")
    if settings.local_mode or settings.local_token:
        raise SetupError(
            "CODLE_LOCAL_MODE and CODLE_LOCAL_TOKEN are for the desktop app only "
            "and must be disabled in production"
        )
    if not settings.database_url.strip():
        raise SetupError(
            "CODLE_DATABASE_URL must be set in production. SQLite is local-only "
            "and does not persist in a serverless function."
        )
    if not settings.github_client_id.strip() or not settings.github_client_secret.strip():
        raise SetupError(
            "CODLE_GITHUB_CLIENT_ID and CODLE_GITHUB_CLIENT_SECRET must be set in "
            "production; sign-in does not work without them"
        )
    for name, value in (
        ("CODLE_WEB_URL", settings.web_url),
        ("CODLE_GITHUB_REDIRECT_URI", settings.github_redirect_uri),
    ):
        if not value.startswith("https://") or _is_local_url(value):
            raise SetupError(
                f"{name} must be the public https URL in production, not {value}"
            )
    if any(not origin.startswith("https://") for origin in origins):
        raise SetupError("CODLE_CORS_ORIGINS must contain https origins only")
    return origins


# The instance is module level and unconditional: the Vercel Python builder
# looks for it in app/main.py.
app = FastAPI(
    title="Codle API",
    description="Real-time AI code quality analysis",
    version="0.1.0",
)

if settings.is_production:
    try:
        origins = _check_production_config()
        configured = True
    except SetupError as exc:
        # Fail closed: no real route is served. The log names variables only.
        logger.error("Refusing to serve API routes: %s", exc)
        origins = settings.cors_origin_list
        configured = False
else:
    # Local extension + Vite landing page
    origins = settings.cors_origin_list or [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    ]
    configured = True

if configured:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # No database work at import time, so a temporary database problem does not
    # stop the function from booting. /health reports the database state.
    app.include_router(auth.router, prefix="/api/v1")
    app.include_router(ai.router, prefix="/api/v1")
    app.include_router(analyze.router, prefix="/api/v1")
    app.include_router(assistant.router, prefix="/api/v1")
    app.include_router(github.router, prefix="/api/v1")
    app.include_router(schema.router, prefix="/api/v1")
    app.include_router(status.router, prefix="/api/v1")
    app.include_router(workspaces.router, prefix="/api/v1")

    @app.exception_handler(WorkspaceError)
    async def workspace_error(request: Request, exc: WorkspaceError):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(Exception)
    async def unhandled_error(request: Request, exc: Exception):
        """Return JSON for every unexpected error, so a client can show the failure.

        Log the type and the path only: a connection string or token must never
        reach the log.
        """
        logger.error(
            "Unhandled error on %s %s: %s",
            request.method,
            request.url.path,
            type(exc).__name__,
        )
        return JSONResponse(
            status_code=500, content={"detail": "The server could not complete the request."}
        )

    @app.get("/health")
    async def health():
        """Readiness: the process is up and the database answers."""
        try:
            store.ping()
        except Exception as exc:
            # Type only: a connection string can contain credentials.
            logger.warning("Health check failed: %s", type(exc).__name__)
            return JSONResponse(
                status_code=503,
                content={"status": "error", "service": "codle", "database": "unavailable"},
            )
        return {"status": "ok", "service": "codle", "database": "ok"}

    @app.get("/health/live")
    async def health_live():
        """Liveness only: the process can answer, the database is not checked."""
        return {"status": "ok", "service": "codle"}

else:
    # A read-only setup page. Every real route answers 503, so no data is
    # served and no database is touched, but the deployment explains itself
    # instead of returning a blank function error.
    app.include_router(status.router, prefix="/api/v1")

    @app.get("/health")
    async def health():
        return JSONResponse(
            status_code=503,
            content={"status": "error", "service": "codle", "database": "unavailable"},
        )

    @app.get("/health/live")
    async def health_live():
        return {"status": "ok", "service": "codle"}

    @app.api_route(
        "/{path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    )
    async def not_configured(path: str):
        return JSONResponse(status_code=503, content={"detail": SETUP_DETAIL})
