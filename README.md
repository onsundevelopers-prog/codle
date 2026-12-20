# Codle

Local-first code review and safe repair, in development.

Codle scans a project folder you choose, shows rule-backed findings and prepares precise patches for your review. It also builds a repository graph and an editable visual map from each repository scan. The deterministic analysis works without AI. AI explanations are optional and use the user's own Gemini or OpenAI key, a server key, or a local model.

**Hosted status: not deployed.** The API, the web app, GitHub sign-in, a PostgreSQL schema and a Vercel configuration exist and pass local checks. No Vercel deployment has been verified, and the schema has not been applied to a real Supabase project. See [Vercel deployment](docs/VERCEL_DEPLOYMENT.md) for the exact steps and the list of unverified items.

## Structure

```
codle/
├── backend/                  FastAPI analysis API and PostgreSQL schema
├── packages/codle-core/      Shared scan, repair, extension and AI client code
├── cli/                      codle-cli source package
├── desktop/                  Electron desktop development build
├── web/                      Honest development-status website
├── extension/                VS Code extension (uses the desktop local engine)
└── docs/                     Architecture, audit and build status
```

## What works

- Local project scanning through the backend.
- Findings with file, line, severity and rule reference.
- PostgreSQL persistence for users, scans, findings and SQL schemas, with owner isolation and RLS turned on. SQLite stays available for local development.
- GitHub OAuth start/callback, encrypted connection storage, disconnect, authorized repository listing and real public-repository scans through the GitHub API or source archive.
- Repository graph from every completed scan: files, imports, exports, routes, env names, SQL tables, services, frameworks, architecture issues and findings.
- Visual workspace at `/workspaces/:id`: generated boards (Blueprint, Data model when SQL exists, User flows, Findings, Work in progress, Environment), pan/zoom canvas, editable cards and links, undo/redo, search, snapshots and sync states. It opens in the browser from the dashboard (GitHub maps) and in the desktop app after a folder scan ("Visual map" or "Map this folder"). The desktop map window also has an "Open in browser" button for local maps. The desktop welcome screen lists saved maps, so users can reopen them after a restart.
- Proposals from map edits: impact analysis, risks, plan, documentation diff, unified patch download for GitHub maps, and local apply with backup, syntax checks where supported, written-content check and rollback for desktop local folders in local mode.
- Multiple fix options with pros, cons and effort for top rule findings in scan detail and the browser demo.
- SQL migration scanning for tables, columns, primary keys, foreign keys, indexes and relationships, plus table search.
- Web `/login`, `/auth/callback`, `/dashboard` and `/workspaces/:workspaceId` routes for GitHub sign-in, repository scanning, visual maps, findings and schema search.
- Profile update and account deletion through the authenticated API.
- VS Code diagnostics in the Problems panel, code actions, hover repair previews and a compiled workspace scan command, backed by the desktop app's local engine.
- Repair previews with a line-level diff.
- Refusal of unsafe fragment, missing-import and note-only patches.
- Backup, atomic write, syntax verification and restore on failure.
- VS Code-compatible extension manifest discovery.
- CLI commands for scan, findings, repair, explain, extensions, status and config.
- Local AI through an OpenAI-compatible loopback server (Ollama), plus per-user
  API keys. Rules and repairs still work with no AI provider.
- PostgreSQL schema with RLS and indexes in `backend/app/schema_postgres.py`,
  applied by the API on first use.
- Desktop onboarding, findings, repair preview, **Open in VS Code / Cursor**, extension list, BYOK settings, the visual map window for local folders and a saved maps list on the welcome screen.

## What is blocked

- Hosted database: the PostgreSQL path and RLS were tested on a local PostgreSQL server (`backend/test_postgres_backend.py`). No real Codle Supabase project exists in this workspace, so no hosted database is connected.
- Vercel deployment: `vercel.json` is written but no deployment was made and verified from this workspace.
- Full GitHub approval by a real user: the device and redirect flows exist and were tested up to the approval step, but no approval was completed in this workspace.
- Live PostgreSQL schema inspection of a user database: SQL migration parsing exists; no user database connection was tested.
- VS Code extension runtime: the extension passes a real VS Code 1.151.0 extension-host test on Linux (headless) against the desktop engine. Windows, macOS and Cursor were not tested. Real VS Code and Cursor launch from the desktop buttons was tested with stand-in commands, not real editors.
- Live paid AI request: no Gemini, OpenAI or xAI key. A local model works without a key; a stub-server test proves the code path.
- AI implementation diffs from visual maps: implementation proposals stop at impact analysis, plan and a `needs_ai` state until a provider is configured.
- GitHub write access from maps: GitHub maps download a unified patch but do not create branches or pull requests. Local apply works only for local folders with the desktop local token in local mode. It keeps file permissions and CRLF newlines, and is verified by backend tests.
- Signed Windows installer, macOS package and auto-update.
- npm publication of `codle-cli`.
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

### CLI

```bash
cd cli
npm install
npm run build
npm test
npm pack
npm install -g ./codle-cli-0.1.0.tgz
codle version
```

The CLI is not published to npm. Set `XAI_API_KEY` in the shell only if you want Grok explanations; the CLI does not store keys.

### Desktop development build

The desktop map window loads the built web app. Build the web app once, then build and start the desktop app:

```bash
cd web
npm install
npm run build
cd ../desktop
npm install
npm run typecheck
npm run build
npm run dev
```

The Electron window needs an Electron binary and a display. The local engine needs `backend/.venv` (see Backend above). See [Desktop architecture](docs/DESKTOP-ARCHITECTURE.md).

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
- [Marketing plan](docs/CODLE_MARKETING_PLAN.md)
- [Development plan](docs/CODLE_DEVELOPMENT_PLAN.md)
- [Vision alignment checklist](docs/CODLE_VISION_ALIGNMENT_CHECKLIST.md)
- [V2 visual map PRD](docs/PRD-V2-FLOWCHART.md)
- [Commercial strategy](docs/CODLE_COMMERCIAL_STRATEGY.md)
- [Credentials required](docs/CODLE_CREDENTIALS_REQUIRED.md)
- [Final readiness report](docs/CODLE_FINAL_READINESS_REPORT.md)
- [Build status](docs/BUILD-STATUS.md)
- [BYOK architecture](docs/BYOK-ARCHITECTURE.md)
- [Desktop architecture](docs/DESKTOP-ARCHITECTURE.md)
- [GitHub integration](docs/GITHUB-INTEGRATION.md)
- [VS Code extension roadmap](docs/VSCODE-EXTENSION-ROADMAP.md)
- [Original audit](AUDIT_REPORT.md)

## Security

Do not put credentials in source files or docs. The service-role key and provider tokens must stay server-side. If a key was exposed in chat or a log, rotate it.
