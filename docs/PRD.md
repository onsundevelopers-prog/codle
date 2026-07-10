# Codle PRD

See the full product requirements document shared in project kickoff.

**Codle** = Grammarly for Software Engineering — a real-time AI code quality layer inside IDEs.

## Core pillars

1. Real-time analysis while typing
2. Smart underlines (Critical / Warning / Suggestion / Opportunity)
3. Click-to-explain panel with learning insights
4. One-click fixes
5. OAuth (Google) authentication
6. Thin IDE plugin + central FastAPI backend

## Phase 1 MVP scope

- VS Code extension
- FastAPI backend with rules engine
- Optional OpenAI layer
- Google OAuth (with dev-mode bypass)

## Out of scope for MVP

- JetBrains plugin
- Team billing
- PostgreSQL / Redis (in-memory for MVP)
- Full Semgrep / ESLint integration
