# Codle

**Grammarly for Software Engineering** — real-time AI code quality inside your IDE.

## Structure

```
codle/
├── backend/     FastAPI analysis API
├── extension/   VS Code extension (Phase 1 MVP)
└── docs/        PRD + build plan
```

## Quick Start

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
cp .env.example .env          # add OPENAI_API_KEY if using AI
uvicorn app.main:app --reload --port 8000
```

### VS Code Extension

```bash
cd extension
npm install
npm run compile
```

Press **F5** in VS Code to launch the Extension Development Host.

Set `codle.backendUrl` to `http://localhost:8000` in settings.

## MVP Features

- Google OAuth login flow
- Real-time code analysis on edit (debounced)
- Severity underlines: Critical / Warning / Suggestion / Opportunity
- Click-to-explain panel with fix + learning insight
- One-click apply fix via code actions
- Rule-based engine (secrets, SQL injection patterns, performance hints)

## Docs

- [PRD](docs/PRD.md)
- [7-Day MVP Plan](docs/MVP-PLAN.md)
