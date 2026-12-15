# Codle

Local-first code review and safe repair, in development.

Codle scans a project folder you choose, shows rule-backed findings and prepares precise patches for your review. The deterministic analysis works without AI. AI explanations are optional and use the user's own Gemini or OpenAI key, a server key, or a local model.

**Hosted status: not deployed.** The API, the web app, GitHub sign-in, a PostgreSQL schema and a Vercel configuration exist and pass local checks. No Vercel deployment has been verified, and the schema has not been applied to a real Supabase project. See [Vercel deployment](docs/VERCEL_DEPLOYMENT.md) for the exact steps and the list of unverified items.

## Structure

```
codle/
├── backend/                  FastAPI analysis API and PostgreSQL schema
├── desktop/                  Electron desktop app and local core supervisor
├── web/                      Honest development-status website
├── extension/                Existing VS Code extension prototype
└── docs/                     Architecture, audit and build status
```

The `packages/codle-core/` and `cli/` paths named in older documents are not present in this branch. The desktop app has its own core modules under `desktop/electron/core/`.

## What works

- Local project scanning through the backend.
- Findings with file, line, severity and rule reference.
- PostgreSQL persistence for users, scans, findings and SQL schemas, with owner isolation and RLS turned on. SQLite stays available for local development.
- GitHub OAuth start/callback, encrypted connection storage, disconnect, authorized repository listing and real public-repository scans through the GitHub API or source archive.
- SQL migration scanning for tables, columns, primary keys, foreign keys, indexes and relationships, plus table search.
- Web `/login`, `/auth/callback` and `/dashboard` routes for GitHub sign-in, repository scanning, findings and schema search.
- Profile update and account deletion through the authenticated API.
- VS Code diagnostics in the Problems panel, code actions, hover repair previews and a compiled workspace scan command (extension path).
- Repair previews with a line-level diff.
- Refusal of unsafe fragment, missing-import and note-only patches.
- Backup, atomic write, syntax verification and restore on failure.
- VS Code-compatible extension manifest discovery.
- Local AI through an OpenAI-compatible loopback server (Ollama), plus per-user
  API keys. Rules and repairs still work with no AI provider.
- PostgreSQL schema with RLS and indexes in `backend/app/schema_postgres.py`,
  applied by the API on first use.
- **Desktop, without a VS Code extension:** VS Code detection, open-workspace discovery, project scanning, TypeScript/Python/HTML/CSS/JSON diagnostics, click-to-open at a line, diff/approval/backup/rollback, AI assistant, tray/background monitoring, startup toggle and NSIS installer configuration. See [desktop/README.md](desktop/README.md).

## What is blocked

- Hosted database: the PostgreSQL path and RLS were tested on a local PostgreSQL server (`backend/test_postgres_backend.py`). No real Codle Supabase project exists in this workspace, so no hosted database is connected.
- Vercel deployment: `vercel.json` is written but no deployment was made and verified from this workspace.
- Full GitHub approval by a real user: the device and redirect flows exist and were tested up to the approval step, but no approval was completed in this workspace.
- Live PostgreSQL schema inspection of a user database: SQL migration parsing exists; no user database connection was tested.
- VS Code extension runtime test: no VS Code extension host is installed; only TypeScript compilation was run.
- Live paid AI request: no Gemini, OpenAI or xAI key. A local model works without a key; a stub-server test proves the code path.
- Signed Windows installer, macOS package and auto-update.
- Clean-Windows acceptance run: no Windows host, VS Code, Wine or NSIS in this workspace. The installer configuration and CI workflow exist, but no installer was built or installed here.
- Electron window runtime in this workspace: the Linux VM has no GTK/NSS/X11 libraries. The renderer and main process build, and the core logic is tested, but the window was not launched.
- Hosted sign-up, payments and multi-user Supabase isolation.

## Quick start

### Backend

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8000
```

The backend uses SQLite at `data/codle.db` when `CODLE_DATABASE_URL` is empty.
Set `CODLE_DATABASE_URL` to use PostgreSQL. Production requires it.

On Windows, use `.venv\Scripts\activate` and the matching Python command.

### Web status site

```bash
cd web
npm install
npm run dev
```

### Desktop development build

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt

cd ../desktop
npm install
npm test
npm run typecheck
npm run build
npm run dev
```

The desktop starts the Python core on a random loopback port with a per-run token. On Windows, use `.venv\Scripts\python.exe` and set `CODLE_PYTHON` if the interpreter is not on PATH. The Electron window needs a display and the GTK/NSS libraries; the Windows installer is built with `npm run dist:win` on Windows. See [desktop/README.md](desktop/README.md) and the [acceptance report](docs/DESKTOP-ACCEPTANCE.md).

## Documentation

- [Vercel deployment](docs/VERCEL_DEPLOYMENT.md)
- [Current state audit](docs/CODLE_CURRENT_STATE_AUDIT.md)
- [Product architecture](docs/CODLE_PRODUCT_ARCHITECTURE.md)
- [Security model](docs/CODLE_SECURITY_MODEL.md)
- [API documentation](docs/CODLE_API_DOCUMENTATION.md)
- [Database schema](docs/CODLE_DATABASE_SCHEMA.md)
- [Scanning engine](docs/CODLE_SCANNING_ENGINE.md)
- [VS Code extension](docs/CODLE_VSCODE_EXTENSION.md)
- [Testing strategy](docs/CODLE_TESTING_STRATEGY.md)
- [Deployment guide](docs/CODLE_DEPLOYMENT_GUIDE.md)
- [Commercial strategy](docs/CODLE_COMMERCIAL_STRATEGY.md)
- [Credentials required](docs/CODLE_CREDENTIALS_REQUIRED.md)
- [Final readiness report](docs/CODLE_FINAL_READINESS_REPORT.md)
- [Build status](docs/BUILD-STATUS.md)
- [BYOK architecture](docs/BYOK-ARCHITECTURE.md)
- [Desktop implementation plan](docs/CODLE_DESKTOP_IMPLEMENTATION_PLAN.md)
- [Desktop acceptance report](docs/DESKTOP-ACCEPTANCE.md)
- [Desktop architecture (earlier design)](docs/DESKTOP-ARCHITECTURE.md)
- [GitHub integration](docs/GITHUB-INTEGRATION.md)
- [VS Code extension roadmap](docs/VSCODE-EXTENSION-ROADMAP.md)
- [Original audit](AUDIT_REPORT.md)

## Security

Do not put credentials in source files or docs. The service-role key and provider tokens must stay server-side. If a key was exposed in chat or a log, rotate it.
