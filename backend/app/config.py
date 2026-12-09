from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="CODLE_", extra="ignore")

    env: str = "development"
    # Local-only escape hatch for extension development without a session.
    # It is OFF by default and must never be enabled in production.
    allow_dev_analyze: bool = False
    secret_key: str = "dev-secret-change-me"
    db_path: str = "data/codle.db"
    google_client_id: str = ""
    google_client_secret: str = ""
    # Project settings expose these as github_client_id / github_secret_key.
    github_client_id: str = Field(
        default="", validation_alias=AliasChoices("CODLE_GITHUB_CLIENT_ID", "github_client_id")
    )
    github_client_secret: str = Field(
        default="", validation_alias=AliasChoices("CODLE_GITHUB_CLIENT_SECRET", "github_secret_key")
    )
    github_redirect_uri: str = "http://127.0.0.1:8000/api/v1/github/callback"
    web_url: str = "http://localhost:5173"
    github_scopes: str = "read:user user:email repo"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-flash-lite-latest"
    # Comma-separated. In production this list is REQUIRED (no * fallback).
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # Rate limits (sliding 1-hour window, per IP and per user id)
    rate_limit_requests_per_hour: int = 600
    rate_limit_ai_per_hour: int = 40

    @property
    def is_production(self) -> bool:
        return self.env.lower() in {"production", "prod"}

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
