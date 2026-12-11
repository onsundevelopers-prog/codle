-- seed.sql
-- Optional demo data for a disposable Supabase project.
--
-- This file NEVER creates Supabase Auth users. A profile requires a real
-- auth.users row, so demo rows are created only when the auth user already
-- exists. Replace the UUID in `demo_user` if you want to seed another account.
--
-- Re-runnable: every insert uses ON CONFLICT DO NOTHING.
-- Do not run this against production customer data.

do $$
declare
  demo_user uuid := '00000000-0000-4000-8000-000000000001';
  demo_scan uuid := '00000000-0000-4000-8000-000000000101';
  demo_schema_scan uuid := '00000000-0000-4000-8000-000000000201';
  demo_project uuid := '00000000-0000-4000-8000-000000000301';
begin
  if not exists (select 1 from auth.users where id = demo_user) then
    raise notice 'Seed skipped: create an auth user with id % first, or edit seed.sql.', demo_user;
    return;
  end if;

  insert into public.projects (id, owner_id, name, description, repo_full_name)
  values (demo_project, demo_user, 'Demo project', 'Seeded example project', 'OWASP/NodeGoat')
  on conflict (id) do nothing;

  insert into public.scans
    (id, user_id, project_id, owner, repo, ref, source, status,
     file_count, finding_count, started_at, finished_at)
  values
    (demo_scan, demo_user, demo_project, 'OWASP', 'NodeGoat', 'main', 'github_api',
     'complete', 40, 1, now() - interval '1 hour', now() - interval '59 minutes')
  on conflict (id) do nothing;

  insert into public.findings
    (id, scan_id, rule_id, severity, title, message, file_path, line,
     column_number, fingerprint, explanation, status)
  values
    ('00000000-0000-4000-8000-000000000401', demo_scan, 'seed-example',
     'warning', 'Seed example finding',
     'Example row created by seed.sql. It is not a real scan result.',
     'example.js', 1, 0, 'seed-example-fingerprint',
     'Replace this row with real scan output. It exists only to show table shape.',
     'open')
  on conflict (id) do nothing;

  insert into public.schema_scans
    (id, user_id, project_id, owner, repo, ref, source, status,
     table_count, relationship_count, warnings, started_at, finished_at)
  values
    (demo_schema_scan, demo_user, demo_project, 'OWASP', 'NodeGoat', 'main', 'github_sql',
     'complete', 2, 1, '["Seeded example"]'::jsonb,
     now() - interval '1 hour', now() - interval '59 minutes')
  on conflict (id) do nothing;

  insert into public.schema_tables
    (scan_id, schema_name, table_name, primary_key, columns, foreign_keys, indexes)
  values
    (demo_schema_scan, 'public', 'users', '["id"]'::jsonb,
     '[{"name":"id","type":"uuid"},{"name":"email","type":"text"}]'::jsonb,
     '[]'::jsonb, '[]'::jsonb)
  on conflict do nothing;

  raise notice 'Seed complete for user %', demo_user;
end;
$$;
