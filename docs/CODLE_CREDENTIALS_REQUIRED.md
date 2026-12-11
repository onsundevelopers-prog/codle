# Codle Credentials Required

Codle uses GitHub as the only identity source and PostgreSQL for data. This
page lists what an operator must supply. It contains no values.

## Required for a hosted deployment

| Credential | Used for | Where it goes |
| --- | --- | --- |
| Vercel account and project | Hosting for the web app and the API | Vercel dashboard |
| PostgreSQL connection string | All Codle data: users, GitHub grants, scans, findings, AI settings | `CODLE_DATABASE_URL`, server only |
| `CODLE_SECRET_KEY` | JWT signing and encryption of stored tokens | Vercel environment variable |
| GitHub OAuth app client ID | Sign-in and repository access | `CODLE_GITHUB_CLIENT_ID` |
| GitHub OAuth app client secret | Code exchange and token revocation | `CODLE_GITHUB_CLIENT_SECRET` |
| Public web origin | CORS, redirect target, OAuth callback | `CODLE_CORS_ORIGINS`, `CODLE_WEB_URL` |
| Domain (optional) | Custom host | Vercel Domains |

Generate the secret with `openssl rand -hex 32`. Do not reuse a value from a
development machine.

### Supabase

Supabase is the recommended managed PostgreSQL host. You need:

- A Supabase project that holds no other application.
- The **transaction pooler** connection string on port `6543`, with
  `sslmode=require`. This is the value for `CODLE_DATABASE_URL`.
- The direct or session connection string on port `5432` to run the SQL
  migrations once.

You do **not** need the Supabase anon key, the publishable key or the
service-role key. The browser never connects to Supabase. Do not add those keys
to Vercel, and do not put them in a `VITE_` variable.

The project database password inside the connection string is a secret. Treat
it like the secret key.

### GitHub OAuth app

1. Create an OAuth app at <https://github.com/settings/developers>.
2. Set the callback to `https://<domain>/api/v1/github/callback`.
3. Enable **Device flow** in the app settings. The web sign-in uses the device
   flow first; it needs no callback URL and works on preview hosts.
4. Copy the client ID and secret to the server environment.

GitHub pauses OAuth apps that are inactive for a long time. Check the app
settings before a release.

## Optional

| Credential | Used for | Notes |
| --- | --- | --- |
| `CODLE_GEMINI_API_KEY` | Shared Gemini provider | Optional. Users can bring their own key. |
| `CODLE_OPENAI_API_KEY` | Shared OpenAI provider | Optional. Users can bring their own key. |
| Local Ollama model | Local AI | Local and desktop runs only. A Vercel function cannot reach the user's computer. |
| Error monitoring DSN | Crash and error reporting | Not integrated yet. |
| Billing provider keys | Paid plans | Not implemented. |
| Email provider | Notifications | Not implemented. |

No AI key is required. Rule analysis and repairs work without a provider.

## Not required anymore

These earlier entries are obsolete:

- `SUPABASE_SERVICE_ROLE_KEY` and the anon or publishable key. The API uses a
  direct PostgreSQL connection instead.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The web app has no Supabase
  client.
- `xAI` key. The AI providers are Gemini, OpenAI and a local OpenAI-compatible
  model.

## Rules

- Put server values in the hosting provider's secret store.
- Never put a secret in a `VITE_` variable. Those values are public.
- Never commit a key or paste it into a document, screenshot or chat.
- Rotate a key immediately if it appears in a log or a commit.
- Rotating `CODLE_SECRET_KEY` makes stored GitHub tokens and AI keys unreadable.
  Users must reconnect after a rotation.
- Use a GitHub App with selected repositories instead of the broad `repo` scope
  before a wide rollout.

## Activation order

1. Create the PostgreSQL database. The API applies the schema in
   `backend/app/schema_postgres.py` on first use.
2. Set the server environment variables and deploy.
3. Check `/health`, then the GitHub sign-in.
4. Confirm that a scan survives a redeploy.
5. Add an AI key only if you want a server-side fallback.
6. Add monitoring before you invite users.
