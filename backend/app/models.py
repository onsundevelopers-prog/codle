from enum import Enum
from typing import Literal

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


class DemoAnalyzeRequest(BaseModel):
    """Body for the public, no-sign-in rules demo on the landing page."""

    language: str = Field(max_length=40)
    content: str = Field(min_length=1, max_length=50_000)


class SolutionOption(BaseModel):
    """One way to resolve an issue, with its trade-offs."""

    title: str
    summary: str
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    effort: Literal["small", "medium", "large"] = "small"
    recommended: bool = False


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
    # A line fix replaces the whole line. A fragment fix replaces only
    # [fix_start, fix_end) inside the line, so CSS/JSX fragments cannot wipe
    # the surrounding code.
    fix_scope: Literal["line", "fragment"] | None = None
    fix_start: int | None = Field(default=None, ge=0)
    fix_end: int | None = Field(default=None, ge=0)
    learning_insight: str | None = None
    best_action: str | None = None
    action_steps: list[str] | None = None
    solutions: list[SolutionOption] | None = None
    rule_id: str


class AnalyzeResponse(BaseModel):
    issues: list[CodeIssue]
    analyzed_at: str


class AssistantDiagnostic(BaseModel):
    line: int = Field(ge=1)
    severity: str = Field(default="warning", max_length=40)
    title: str = Field(default="", max_length=300)
    message: str = Field(default="", max_length=2000)


class AssistantRequest(BaseModel):
    task: Literal["explain", "fix", "refactor", "generate", "architecture"]
    file_path: str = Field(max_length=500)
    language: str = Field(max_length=40)
    content: str = Field(max_length=200_000)
    project_root: str = Field(max_length=500)
    instruction: str = Field(default="", max_length=4000)
    selection: str = Field(default="", max_length=20_000)
    diagnostics: list[AssistantDiagnostic] = Field(default_factory=list, max_length=20)
    project_summary: str = Field(default="", max_length=4000)


class AssistantChange(BaseModel):
    path: str
    content: str
    summary: str = ""


class AssistantResponse(BaseModel):
    answer: str
    changes: list[AssistantChange] = Field(default_factory=list)
    provider: str
    model: str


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


class WorkspaceCreateRequest(BaseModel):
    scan_id: str = Field(min_length=1, max_length=64)
    name: str | None = Field(default=None, max_length=160)


class LocalWorkspaceCreateRequest(BaseModel):
    root_path: str = Field(min_length=1, max_length=1000)
    name: str | None = Field(default=None, max_length=160)


class WorkspaceUpdateRequest(BaseModel):
    expected_version: int = Field(ge=1)
    title: str | None = Field(default=None, max_length=160)
    # The board document is validated in app.workspace.validate_document so
    # the limits can name the exact board/card that is invalid.
    boards: list[dict] = Field(max_length=30)
    # Generated cards the user removed. They are kept as tombstones so a
    # rescan does not bring them back.
    removed: list[dict] = Field(default_factory=list, max_length=300)


class WorkspaceProposalRequest(BaseModel):
    title: str = Field(default="", max_length=160)
    intent: Literal["auto", "documentation", "architecture", "implementation"] = "auto"
    description: str = Field(default="", max_length=4000)
    card_ids: list[str] = Field(default_factory=list, max_length=500)


class WorkspaceApplyRequest(BaseModel):
    confirm: bool = False


class WorkspaceRescanRequest(BaseModel):
    ref: str | None = Field(default=None, max_length=200)
