# Retired: Supabase Auth schema

This directory is a marker only. The 18-table Supabase Auth schema that used to
live here is retired and is no longer in the tree. It is available in git
history (commit `39cb92c`, path `docs/legacy/supabase-auth-schema/`).

Codle does not use Supabase Auth: the only identity is GitHub OAuth, and the
API owns sessions. The live schema is `backend/app/schema_postgres.py`, applied
by the API.

Do not restore or apply those files. Their table names (`profiles`,
`github_connections`, `scans`) conflict with the canonical schema.
