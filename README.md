# Codle

Local-first code review and safe repair, in development.

Codle scans a project folder you choose, shows rule-backed findings and prepares precise patches for your review. The deterministic analysis works without AI. AI explanations are optional and use a customer-owned xAI key.

**Production verdict: NOT READY.** A local backend, real public-repository scans, SQL schema scans and a working web shell exist. Full GitHub consent, a hosted database, billing and a signed installer are not active. See [Final readiness](docs/CODLE_FINAL_READINESS_REPORT.md).

## Structure

```
codle/
├── backend/                  FastAPI analysis API
├── packages/codle-core/      Shared scan, repair, extension and xAI client code
├── cli/                      codle-cli source package
├── desktop/                  Electron desktop development build
├── web/                      Honest development-status website
├── extension/                Existing VS Code extension prototype
└── docs/                     Architecture, audit and build status
```

## What works

- Local project scanning through the backend.
- Findings with file, line, severity and rule reference.
- SQLite persistence for users, scans, findings and SQL schemas, with owner isolation.
- GitHub OAuth start/callback, encrypted connection storage, disconnect, authorized repository listing and real public-repository scans through the GitHub API or source archive.
- SQL migration scanning for tables, columns, primary keys, foreign keys, indexes and relationships, plus table search.
- Web `/login`, `/auth/callback` and `/dashboard` routes for GitHub sign-in, repository scanning, findings and schema search.
- Profile update and account deletion through the authenticated API.
- VS Code diagnostics in the Problems panel, code actions, hover repair previews and a compiled workspace scan command.
- Repair previews with a line-level diff.
- Refusal of unsafe fragment, missing-import and note-only patches.
- Backup, atomic write, syntax verification and restore on failure.
- VS Code-compatible extension manifest discovery.
- CLI commands for scan, findings, repair, explain, extensions, status and config.
- Desktop onboarding, findings, repair preview, extension list and BYOK settings.

## What is blocked

- Supabase schema, auth and RLS: the project in settings is a stock/classroom app, not Codle. No correct Codle database is available.
- Full GitHub OAuth callback and private-repository access: start URL and state validation work; no user consent or GitHub App installation was available.
- Full GitHub consent callback and private-repository access: the web sign-in and dashboard routes exist, but no real user callback was completed.
- Live PostgreSQL/Supabase schema inspection: SQL migration parsing exists; no live database connection was tested.
- VS Code extension runtime test: no VS Code extension host is installed; only TypeScript compilation was run.
- Live Grok request: no `XAI_API_KEY`.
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

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm run dev
```

The Electron window needs an Electron binary and a display. See [Desktop architecture](docs/DESKTOP-ARCHITECTURE.md).

## Documentation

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
- [Supabase architecture](docs/SUPABASE-ARCHITECTURE.md)
- [BYOK architecture](docs/BYOK-ARCHITECTURE.md)
- [Desktop architecture](docs/DESKTOP-ARCHITECTURE.md)
- [GitHub integration](docs/GITHUB-INTEGRATION.md)
- [VS Code extension roadmap](docs/VSCODE-EXTENSION-ROADMAP.md)
- [Original audit](AUDIT_REPORT.md)

## Security

Do not put credentials in source files or docs. The service-role key and provider tokens must stay server-side. If a key was exposed in chat or a log, rotate it.
