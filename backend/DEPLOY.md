# Deploy Codle API (Railway)

Health check path: **`GET /health`** (unchanged).

## 1. Push the repo to GitHub

Private is fine. The API lives in the `backend/` folder.

## 2. Create a Railway project

1. [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**
2. Select this repository
3. Open the new service → **Settings**
4. Set **Root Directory** to `backend`
5. Set **Builder** to **Dockerfile** (Railway should detect `backend/Dockerfile`)

If you prefer Nixpacks without Docker, set the start command to:

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

(`Procfile` is included for platforms that read it.)

## 3. Set environment variables

In Railway → service → **Variables**, add:

| Variable | Required | Example |
|----------|----------|---------|
| `CODLE_ENV` | yes | `production` |
| `CODLE_SECRET_KEY` | yes | output of `openssl rand -hex 32` |
| `CODLE_CORS_ORIGINS` | yes in prod | `https://your-app.vercel.app` |
| `CODLE_GEMINI_API_KEY` | yes for AI | from Google AI Studio |
| `CODLE_GEMINI_MODEL` | no | `gemini-flash-lite-latest` |
| `CODLE_OPENAI_API_KEY` | no | only if not using Gemini |
| `CODLE_OPENAI_MODEL` | no | `gpt-4o-mini` |
| `CODLE_RATE_LIMIT_REQUESTS_PER_HOUR` | no | `600` |
| `CODLE_RATE_LIMIT_AI_PER_HOUR` | no | `40` |
| `CODLE_GOOGLE_CLIENT_ID` | no | optional |
| `CODLE_GOOGLE_CLIENT_SECRET` | no | optional |
| `CODLE_GITHUB_CLIENT_ID` | for GitHub login | GitHub OAuth app client ID |
| `CODLE_GITHUB_CLIENT_SECRET` | for GitHub login | GitHub OAuth app client secret |
| `CODLE_GITHUB_REDIRECT_URI` | for GitHub login | `https://YOUR-API/api/v1/github/callback` |
| `CODLE_GITHUB_SCOPES` | no | default `read:user user:email repo` |
| `CODLE_DB_PATH` | no | default `data/codle.db`; needs a persistent volume |

Generate a secret:

```bash
openssl rand -hex 32
```

## 4. Generate a public domain

Railway → service → **Settings** → **Networking** → **Generate Domain**.

Copy the URL, e.g. `https://codle-api-production.up.railway.app`.

## 5. Verify

```bash
curl https://YOUR-RAILWAY-URL/health
```

Expect:

```json
{"status":"ok","service":"codle"}
```

Optional analyze smoke test (dev-style body; production needs a Bearer token unless you temporarily test from a logged-in client):

```bash
curl -s -X POST https://YOUR-RAILWAY-URL/api/v1/analyze \
  -H "Content-Type: application/json" \
  -d "{\"file_path\":\"t.py\",\"language\":\"python\",\"content\":\"password = \\\"hunter2hunter2\\\"\\n\"}"
```

In production without a token this returns **401** — that is expected.

## 6. After the landing page is live

Update `CODLE_CORS_ORIGINS` to include your Vercel URL (comma-separated, no spaces required but allowed), then redeploy/restart the service.

## Notes

- Do **not** bake `.env` into the Docker image; Railway injects Variables at runtime.
- Rate limits are in-memory (per instance). For multi-replica deploys later, swap to Redis.
- AI is capped separately from total analyze requests so rules underlines still work when the AI budget is exhausted.
- SQLite is a single-node development store. A Railway container without a volume loses users, scans and findings on redeploy. Hosted production still needs the reviewed Supabase/Postgres schema and RLS.
- The GitHub OAuth app must allow the exact callback URI. The current `repo` scope is broad; replace it with a GitHub App before hosting private repositories.
- Open `/api/v1/github/start` to begin GitHub authorization. The callback returns a Codle session; it is not yet connected to a web or editor account picker.
