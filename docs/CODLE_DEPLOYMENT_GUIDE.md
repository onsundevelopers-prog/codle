# Codle Deployment Guide

This page is the short map. The full hosted procedure is in
[Vercel deployment](VERCEL_DEPLOYMENT.md).

## Local development

Backend:

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
CODLE_ENV=development \
CODLE_SECRET_KEY=local-dev-only-change-me \
CODLE_DB_PATH="$PWD/data/codle.db" \
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Health check: `curl http://127.0.0.1:8000/health`.

Web:

```bash
cd web
npm ci
npm run dev
```

The Vite dev server proxies `/api` to `http://127.0.0.1:8000`. A production
build uses the same-origin `/api/v1` path. Set `VITE_API_URL` only when the web
app and the API use different hosts.

To use PostgreSQL locally, set `CODLE_DATABASE_URL`. When it is empty, the
backend uses the SQLite file at `CODLE_DB_PATH`.

Extension:

```bash
cd extension
npm ci
npm run compile
```

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `CODLE_ENV` | Yes | `development` or `production`. |
| `CODLE_SECRET_KEY` | Yes | JWT signing and encryption of stored GitHub tokens and AI keys. |
| `CODLE_DATABASE_URL` | Production | PostgreSQL URL. Required when `CODLE_ENV=production`. |
| `CODLE_DB_PATH` | Local only | SQLite file when `CODLE_DATABASE_URL` is empty. |
| `CODLE_CORS_ORIGINS` | Production | Exact browser origin list, comma-separated, no wildcard. |
| `CODLE_WEB_URL` | Yes | Web origin used by the GitHub redirect flow. |
| `CODLE_GITHUB_CLIENT_ID` | For GitHub | OAuth app client ID. |
| `CODLE_GITHUB_CLIENT_SECRET` | For GitHub | OAuth app client secret. Server only. |
| `CODLE_GITHUB_REDIRECT_URI` | For GitHub | Must match the OAuth app callback exactly. |
| `CODLE_GITHUB_SCOPES` | No | Default `read:user user:email repo`. |
| `CODLE_TRUSTED_PROXY` | Hosted | `true` behind Vercel or another proxy. |
| `CODLE_ALLOW_DEV_ANALYZE` | No | Local-only analyze bypass. Never `true` in production. |
| `CODLE_OPENAI_API_KEY` / `CODLE_OPENAI_MODEL` | No | Optional shared OpenAI provider. |
| `CODLE_GEMINI_API_KEY` / `CODLE_GEMINI_MODEL` | No | Optional shared Gemini provider. |
| `CODLE_LOCAL_AI_ENABLED` | No | Local OpenAI-compatible model. `false` on Vercel. |
| `CODLE_LOCAL_AI_BASE_URL` | No | Local endpoint, default `http://127.0.0.1:11434/v1`. |
| `CODLE_LOCAL_AI_MODEL` | No | Local model name; first discovered model when empty. |
| `CODLE_ALLOW_REMOTE_LOCAL_AI` | No | Keep `false`. A remote value is a request-forgery path. |
| `CODLE_RATE_LIMIT_REQUESTS_PER_HOUR` | No | Default `3000`. |
| `CODLE_RATE_LIMIT_AI_PER_HOUR` | No | Default `40`. |
| `VITE_API_URL` | No | Public API origin including `/api/v1`. Leave unset on Vercel. |

The full list with descriptions is in `.env.example` at the repository root.
Never commit a real value.

## Database

- Local: SQLite file at `CODLE_DB_PATH`.
- Hosted: PostgreSQL through `CODLE_DATABASE_URL`.
- Schema: `backend/app/schema_postgres.py`. The API applies it on first use;
  by hand: `backend/.venv/bin/python -m app.schema_postgres | psql "$CODLE_DATABASE_URL"`.
- The backend connects as the table owner. RLS is on for every table and no
  policy is granted to client roles. The browser never talks to the database.
- Supabase pooler: port `6543`, `sslmode=require`. Use the direct or session
  connection on port `5432` to run migrations, and the pooler for the app.

The older `supabase/` migration set was written for Supabase Auth and is not
used by this application. Do not apply it to the Codle database.

## Vercel

`vercel.json` deploys one project with two services:

| Service | Root | Framework | Public path |
| --- | --- | --- | --- |
| `backend` | `backend` | `fastapi` | `/health`, `/api/*` |
| `web` | `web` | `vite` | `/*` (catch-all, last rule) |

Set every server variable on the Vercel project, use the Supabase pooler URL,
and set `CODLE_LOCAL_AI_ENABLED=false`. Do not set `VITE_API_URL`.

Follow [Vercel deployment](VERCEL_DEPLOYMENT.md) for the Supabase steps, the
GitHub OAuth app, the first-run checks, the domain, rollback and the
troubleshooting table.

Vercel Functions have no persistent disk. A SQLite file in `/tmp` is per
instance and is lost on a cold start. Do not run production on SQLite.

## Container hosting (Railway or similar)

1. Build the image from the repository Dockerfile.
2. Set `CODLE_ENV=production`, a strong `CODLE_SECRET_KEY`,
   `CODLE_CORS_ORIGINS`, `CODLE_WEB_URL` and `CODLE_DATABASE_URL`.
3. Set the health check to `/health`.
4. Set `CODLE_TRUSTED_PROXY=true` only when the platform sets
   `X-Forwarded-For`.
5. Configure the GitHub callback to the public HTTPS host.
6. Add log retention and an error monitor.

A container-local SQLite file is not durable across deploys. Use PostgreSQL.

## Production checklist

- [ ] Strong `CODLE_SECRET_KEY`; not the development default.
- [ ] `CODLE_DATABASE_URL` points to the managed database.
- [ ] Migrations applied in order; RLS check returns zero rows.
- [ ] CORS list exact, no wildcard.
- [ ] GitHub OAuth app callback exact; Device flow enabled.
- [ ] `/health` returns `{"status":"ok","service":"codle","database":"ok"}`.
- [ ] Sign-in ends on `/dashboard`.
- [ ] A scan survives a redeploy.
- [ ] `CODLE_ALLOW_DEV_ANALYZE=false`.
- [ ] `CODLE_ALLOW_REMOTE_LOCAL_AI=false`.
- [ ] `CODLE_LOCAL_AI_ENABLED=false` on serverless.
- [ ] Backups and a restore drill.
- [ ] Error monitoring without secret values in the log.

## Rollback

- Vercel: Deployments → previous deployment → Promote to Production.
- Migrations are additive; do not drop tables to roll back code.
- Rotating `CODLE_SECRET_KEY` makes stored GitHub tokens and AI keys
  unreadable. Users must reconnect.
- Rotate a key immediately if it appears in a log, a commit or a screenshot.

## Current verification state

The local backend, the web build and the extension compile were verified in
this workspace. The Vercel services configuration exists but was not deployed.
No public deployment, hosted database or OAuth callback was verified here.
