from enum import Enum

from pydantic import BaseModel, Field


class Severity(str, Enum):
    critical = "critical"
    warning = "warning"
    suggestion = "suggestion"
    opportunity = "opportunity"
    vibe = "vibe"


class AnalyzeRequest(BaseModel):
    file_path: str = Field(max_length=500)
    language: str = Field(max_length=40)
    content: str = Field(max_length=2_000_000)
    project_root: str | None = Field(default=None, max_length=500)
    # 1-based line numbers the user recently edited / is viewing — AI prioritizes these
    focus_lines: list[int] | None = None


class CodeIssue(BaseModel):
    id: str
    severity: Severity
    title: str
    message: str
    line: int = Field(ge=1)
    column: int = Field(ge=0, default=0)
    end_line: int | None = None
    end_column: int | None = None
    impact: str
    explanation: str
    # One-sentence plain-English version for non-programmers
    layman: str | None = None
    suggested_fix: str | None = None
    fix_code: str | None = None
    learning_insight: str | None = None
    best_action: str | None = None
    action_steps: list[str] | None = None
    rule_id: str


class AnalyzeResponse(BaseModel):
    issues: list[CodeIssue]
    analyzed_at: str


class VerifyRequest(BaseModel):
    language: str = Field(max_length=40)
    content: str = Field(max_length=2_000_000)


class VerifyResponse(BaseModel):
    valid: bool
    error: str | None = None


class RepairRequest(BaseModel):
    language: str = Field(max_length=40)
    content: str = Field(max_length=2_000_000)
    line: int = Field(ge=1)
    end_line: int | None = None
    title: str = ""
    message: str = ""
    failed_fix: str = ""
    error: str = ""


class RepairResponse(BaseModel):
    fix_code: str | None = None
    line: int | None = None
    end_line: int | None = None


class GitHubScanRequest(BaseModel):
    owner: str = Field(min_length=1, max_length=100)
    repo: str = Field(min_length=1, max_length=100)
    ref: str | None = Field(default=None, max_length=200)


class SchemaScanRequest(BaseModel):
    owner: str = ""
    repo: str = ""
    ref: str | None = None
    sql: str | None = Field(default=None, max_length=2_000_000)


class SchemaFindRequest(BaseModel):
    query: str = Field(min_length=2, max_length=200)
    scan_id: str | None = None


class AISettingsRequest(BaseModel):
    provider: str = Field(pattern="^(gemini|openai|local)$")
    model: str = Field(default="", max_length=120)
    base_url: str = Field(default="", max_length=300)
    api_key: str | None = Field(default=None, max_length=500)


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    picture: str | None = Field(default=None, max_length=500)


class GoogleAuthRequest(BaseModel):
    id_token: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserProfile(BaseModel):
    id: str
    email: str
    name: str
    picture: str | None = None
    plan: str = "free"
