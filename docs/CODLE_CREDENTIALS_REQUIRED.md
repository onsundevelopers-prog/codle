# Codle Credentials Required

## Present in this workspace

These names come from project settings. Values are masked here.

| Name | Used for | State |
| --- | --- | --- |
| `github_client_id` | GitHub OAuth authorize URL | Present; OAuth start returns a GitHub URL |
| `github_secret_key` | GitHub code exchange | Present; full callback not tested |
| `supabase_project_id` | Intended hosted database | Present but points to a stock/classroom project |
| `supabase_pub_key` | Client Supabase key | Present; not a Codle project key |
| `supabase_secret_key` | Server Supabase key | Present; not used because the project is wrong |
| `supabase_url` | Supabase endpoint | Present; not used for Codle data |

## Still required

| Credential | Needed for | Why blocked |
| --- | --- | --- |
| Verified GitHub OAuth callback URL | Real consent | GitHub app must allow the exact callback |
| Authorized GitHub test account/repo | Repository listing and private access | No real user token consent was completed |
| GitHub App ID, private key, installation ID | Least-privilege repository access | App flow not built |
| Correct Codle Supabase project URL | Hosted Postgres | Current project has unrelated classroom tables |
| Correct Supabase anon key | Browser auth and RLS | Same |
| Correct Supabase service-role key | Trusted server operations | Same; must never reach client |
| Read-only PostgreSQL/Supabase database URL | Live schema inspection | No authorized database exists |
| `CODLE_SECRET_KEY` production value | JWT and token encryption | Local default is not production-safe |
| xAI or approved model key | AI explanations | No key present |
| Stripe secret and webhook secret | Billing | No account or products configured |
| SMTP or email provider | Invitations and notifications | Not configured |
| Hosting account/domain | Public deployment | No verified public deployment |

## Rules

- Do not paste a key into source, a document or a commit.
- Put server keys in the hosting provider's secret store.
- Put only publishable browser keys in the web build.
- Use a read-only database role for schema inspection.
- Use selected-repository GitHub App permissions instead of broad `repo` scope.
- Revoke test grants after testing.
- Rotate a key immediately if it appears in a log or commit.

## Activation order

1. Correct Codle Supabase project and RLS migration.
2. GitHub OAuth callback or GitHub App installation.
3. Read-only database schema connection.
4. Billing sandbox.
5. AI key with a hard spend cap.
6. Hosted deployment and monitoring.
