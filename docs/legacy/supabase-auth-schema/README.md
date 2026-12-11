# Retired: Supabase Auth schema

These files are history, not part of the deployed product. They build a
18-table schema keyed to `auth.users` and Supabase Auth. Codle does not use
Supabase Auth: the only identity is GitHub OAuth, and the API owns sessions.

The live schema is `backend/app/schema_postgres.py`, applied by the API.

Do not run these files on the Codle database. Their table names (`profiles`,
`github_connections`, `scans`) conflict with the canonical schema. The local
test harness paths in `tests/run_local_pg.py` refer to the old `supabase/`
layout and will not run from here.
