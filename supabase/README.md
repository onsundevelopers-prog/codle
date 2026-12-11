# Supabase: database only

Codle uses Supabase as a managed PostgreSQL host. It does **not** use Supabase
Auth: the only identity source is GitHub OAuth, and the FastAPI backend owns
sessions.

The canonical schema is defined once in `backend/app/schema_postgres.py` and is
applied by the API on first use. To apply or inspect it by hand:

```bash
backend/.venv/bin/python -m app.schema_postgres | psql "$CODLE_DATABASE_URL"
```

The tables have Row Level Security enabled with no policy, and the public
`anon` / `authenticated` table grants are revoked. With the publishable key a
client can read nothing. The API connects as the table owner and is not
restricted. Never put the database URL, the service role key or a secret key in
the frontend.

The older Supabase-Auth migration set (profiles keyed to `auth.users`) is not
used by this application and was removed from the tree; see
`docs/legacy/supabase-auth-schema/README.md`. Do not restore or apply it to the
Codle database; it would create a second, conflicting set of tables.
