from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import store
from app.config import settings
from app.routers import analyze, auth, github, schema

app = FastAPI(
    title="Codle API",
    description="Real-time AI code quality analysis",
    version="0.1.0",
)

if settings.is_production:
    origins = settings.cors_origin_list
    if not origins:
        raise RuntimeError(
            "CODLE_CORS_ORIGINS must be set to a comma-separated allowlist in production"
        )
else:
    # Local extension + Vite landing page
    origins = settings.cors_origin_list or [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

store.initialize()

app.include_router(auth.router, prefix="/api/v1")
app.include_router(analyze.router, prefix="/api/v1")
app.include_router(github.router, prefix="/api/v1")
app.include_router(schema.router, prefix="/api/v1")


@app.get("/health")
async def health():
    return {"status": "ok", "service": "codle"}
