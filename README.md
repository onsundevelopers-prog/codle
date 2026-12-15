# Codle

Local-first code review and safe repair, with a hosted dashboard and VS Code extension.

Codle scans a project folder you choose or a GitHub repository you authorize, shows rule-backed findings with the exact evidence line, and prepares precise patches for your review. The deterministic analysis works without AI. AI explanations are optional and use the user's own Gemini or OpenAI key, a server key, or a local model.

**Hosted status: live at [codle-snowy.vercel.app](https://codle-snowy.vercel.app).** The web app and FastAPI backend run on Vercel. The API uses a hosted PostgreSQL database. See [project status](docs/PROJECT_STATUS_2026-12-15.md) for the exact checks and the limits.

## Structure

```
codle/
├── backend/                  FastAPI analysis API and PostgreSQL/SQLite store
├── desktop/                  Standalone Electron desktop app with a local core
├── web/                      Website, GitHub sign-in and hosted dashboard
├── extension/                VS Code extension: diagnostics, fixes and GitHub sign-in
└── docs/                     Architecture, audit, deployment and status docs
```

The `packages/codle-core/` and `cli/` paths named in older documents are not present in this branch. The desktop app has its own core modules under `desktop/electron/core/`.

## What works

- **Hosted web app** at `https://codle-snowy.vercel.app`: `/`, `/scan`, `/login`, `/auth/callback` and `/dashboard`.
- **GitHub sign-in** through the device flow. The browser shows a code, GitHub approves it, and the backend issues a Codle session. The GitHub token stays encrypted on the backend.
- **Hosted dashboard** with live profile, GitHub status, repository list, repository scans, scan history, finding detail, SQL schema scans, table search, AI provider settings and profile update. No sample data.
- **Repository scans** with rule-backed findings stored with evidence line, explanation, impact and fix advice. Each scan is limited to 300 files, 12 MB of source and 240 seconds, and says when it is partial.
- **Local project scanning** through the desktop app and the backend `/analyze` API.
- **PostgreSQL persistence** for users, scans, findings, SQL schemas and AI settings, with owner isolation and RLS turned on. SQLite stays available for local development.
- **Desktop app, without a VS Code extension:** folder picker, file watchers, language and framework detection, TypeScript/Python/HTML/CSS/JSON diagnostics, click-to-open at a line in VS Code, diff/approval/backup/rollback, verified AI repair proposals, tray, startup item and NSIS installer configuration. See [desktop/README.md](desktop/README.md).
- **VS Code extension:** Problems-panel diagnostics, Quick Fix actions only for real fixes (never a comment marker), hover repair previews, safe apply with snapshot/verify/rollback, workspace scan, and real GitHub device sign-in stored in VS Code SecretStorage.
- **Repair safety:** backup, atomic write, syntax verification, automatic restore on failure, and rollback of applied changes.
- **AI providers:** local OpenAI-compatible server (Ollama) and encrypted per-user API keys, plus optional server keys. Rule analysis and repairs still work with no AI provider.
- **Automated checks:** backend unit and integration scripts, PostgreSQL/RLS tests, desktop and extension tests, web lint and build, and CI jobs for each area.

## What is not verified or not built

- **Signed installers and auto-update:** the Windows NSIS installer and smoke test exist in `.github/workflows/desktop-windows.yml`, but no signed installer, macOS package or update feed has been verified here. An unsigned Linux AppImage builds with `npm run dist:linux`; it was built but not launched in this workspace.
- **VS Code extension host:** the extension compiles and its sign-in and fix-policy logic pass Node tests, but it has not been run inside a real VS Code window or published to the Marketplace.
- **Real AI provider request:** no paid Gemini/OpenAI key is configured in this workspace. The local AI path is tested with a local OpenAI-compatible stub server.
- **Live PostgreSQL schema inspection:** SQL migration parsing exists; Codle does not connect to a user's database to read a live catalog.
- **Private repository scan:** the code path exists, but the hosted test used a public repository.
- **Billing, teams and audit events:** not built. Pro is not for sale.
- **Hosted dashboard scan in a signed-in browser:** the account owner approved GitHub sign-in, but the signed-in dashboard and a hosted scan were not re-checked inside that browser by the agent. The same endpoints are covered by local API tests and production status checks.
- **Current local changes:** finding detail storage, schema version 2, device reconnect in the dashboard and extension sign-in are in this working tree and are not deployed to production yet.

## Quick start

### Backend

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8000
```

The backend uses SQLite at `data/codle.db` when `CODLE_DATABASE_URL` is empty. Set `CODLE_DATABASE_URL` to use PostgreSQL. Production requires it.

On Windows, use `.venv\Scripts\activate` and the matching Python command.

### Web app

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

The desktop starts the Python core on a random loopback port with a per-run token. On Windows, use `.venv\Scripts\python.exe` and set `CODLE_PYTHON` if the interpreter is not on PATH. The Electron window needs a display and the GTK/NSS libraries; the Windows installer is built with `npm run dist:win` on Windows. See [desktop/README.md](desktop/README.md), the [desktop acceptance report](docs/DESKTOP-ACCEPTANCE.md) and [build status](docs/BUILD-STATUS.md).

## Documentation

- [Project status, 2026-12-15](docs/PROJECT_STATUS_2026-12-15.md)
- [Vercel deployment](docs/VERCEL_DEPLOYMENT.md)
- [Current state audit (2026-12-09, historical)](docs/CODLE_CURRENT_STATE_AUDIT.md)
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
- [Final readiness report (2026-12-09, historical)](docs/CODLE_FINAL_READINESS_REPORT.md)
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
