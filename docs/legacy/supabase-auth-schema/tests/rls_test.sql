-- rls_test.sql
-- Two-user RLS test for the Codle hosted schema.
--
-- HOW TO RUN
--   Supabase Dashboard -> SQL Editor -> paste this file -> Run.
--   Run it only after migrations 001-008.
--
-- WHAT IT DOES
--   * Creates two Supabase Auth users inside one transaction. The profile
--     trigger creates their profiles.
--   * Seeds one project, scan, finding, schema scan and GitHub connection for
--     user A, using the postgres role.
--   * Switches to the `authenticated` role and impersonates A, then B, through
--     request.jwt.claims (this is how PostgREST sets auth.uid()).
--   * Asserts that B cannot read, update, delete or claim A's rows, cannot read
--     secret columns, and cannot insert rows owned by A.
--   * Rolls back. No test user or test data remains.
--
-- If your Supabase version rejects the direct auth.users insert, create two
-- users in Authentication -> Users, replace the two UUIDs below, and delete the
-- `insert into auth.users` block.

begin;

-- Fixed UUIDs so the assertions can name rows:
--   user A 00000000-0000-4000-8000-0000000000a1
--   user B 00000000-0000-4000-8000-0000000000b2

-- 1. Two auth users. The trigger from migration 002 creates the profiles.
insert into auth.users
  (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000',
   '00000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated',
   'rls-a@example.test', now(), '{"full_name":"RLS User A"}'::jsonb),
  ('00000000-0000-0000-0000-000000000000',
   '00000000-0000-4000-8000-0000000000b2', 'authenticated', 'authenticated',
   'rls-b@example.test', now(), '{"full_name":"RLS User B"}'::jsonb);

-- 2. Seed data owned by A, as postgres (bypasses RLS on purpose).
insert into public.github_connections
  (user_id, github_id, login, token_ciphertext, scopes)
values
  ('00000000-0000-4000-8000-0000000000a1', 424242, 'rls-user-a',
   'test-ciphertext-not-a-real-token', 'read:user user:email repo');

insert into public.projects (id, owner_id, name)
values ('00000000-0000-4000-8000-0000000005d1',
        '00000000-0000-4000-8000-0000000000a1', 'RLS Project A');

insert into public.scans
  (id, user_id, project_id, owner, repo, ref, source, status, file_count, finding_count)
values
  ('00000000-0000-4000-8000-0000000005c1',
   '00000000-0000-4000-8000-0000000000a1',
   '00000000-0000-4000-8000-0000000005d1',
   'rls-owner', 'rls-repo', 'main', 'github_api', 'complete', 1, 1);

insert into public.findings
  (id, scan_id, rule_id, severity, title, message, file_path, line, fingerprint)
values
  ('00000000-0000-4000-8000-0000000005f1',
   '00000000-0000-4000-8000-0000000005c1',
   'rls-test-rule', 'warning', 'RLS test finding', 'Owned by user A',
   'src/example.js', 10, 'rls-test-fingerprint');

insert into public.schema_scans
  (id, user_id, owner, repo, source, status, table_count, relationship_count)
values
  ('00000000-0000-4000-8000-000000000571',
   '00000000-0000-4000-8000-0000000000a1',
   'rls-owner', 'rls-repo', 'sql', 'complete', 1, 0);

insert into public.schema_tables
  (id, scan_id, schema_name, table_name, primary_key)
values
  ('00000000-0000-4000-8000-000000000572',
   '00000000-0000-4000-8000-000000000571', 'public', 'users', '["id"]'::jsonb);

insert into public.ai_settings
  (user_id, provider, model, key_ciphertext, is_default)
values
  ('00000000-0000-4000-8000-0000000000a1', 'openai', 'gpt-4o-mini',
   'test-ciphertext-not-a-real-key', true);

-- 3. User A: own rows are visible.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';

do $$
declare
  n integer;
begin
  select count(*) into n from public.profiles
   where id = '00000000-0000-4000-8000-0000000000a1';
  if n <> 1 then
    raise exception 'FAIL: user A cannot read own profile (rows=%)', n;
  end if;

  select count(*) into n from public.scans
   where id = '00000000-0000-4000-8000-0000000005c1';
  if n <> 1 then
    raise exception 'FAIL: user A cannot read own scan (rows=%)', n;
  end if;

  select count(*) into n from public.findings
   where scan_id = '00000000-0000-4000-8000-0000000005c1';
  if n <> 1 then
    raise exception 'FAIL: user A cannot read own finding (rows=%)', n;
  end if;

  select count(*) into n from public.schema_tables
   where scan_id = '00000000-0000-4000-8000-000000000571';
  if n <> 1 then
    raise exception 'FAIL: user A cannot read own schema table (rows=%)', n;
  end if;

  update public.scans set status = 'complete'
   where id = '00000000-0000-4000-8000-0000000005c1';
  if not found then
    raise exception 'FAIL: user A cannot update own scan';
  end if;

  -- Secret column must be unreadable even for the owner.
  begin
    perform token_ciphertext from public.github_connections
      where user_id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: github token column is readable by authenticated';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform key_ciphertext from public.ai_settings
      where user_id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: AI key column is readable by authenticated';
  exception
    when insufficient_privilege then null;
  end;

  raise notice 'PASS: user A owns and can read own rows; secrets are hidden';
end
$$;

-- 4. User B: A's rows are invisible and cannot be changed or claimed.
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}';

do $$
declare
  n integer;
begin
  select count(*) into n from public.scans
   where id = '00000000-0000-4000-8000-0000000005c1';
  if n <> 0 then
    raise exception 'FAIL: user B can read A scan (rows=%)', n;
  end if;

  select count(*) into n from public.findings
   where scan_id = '00000000-0000-4000-8000-0000000005c1';
  if n <> 0 then
    raise exception 'FAIL: user B can read A findings (rows=%)', n;
  end if;

  select count(*) into n from public.schema_tables
   where scan_id = '00000000-0000-4000-8000-000000000571';
  if n <> 0 then
    raise exception 'FAIL: user B can read A schema tables (rows=%)', n;
  end if;

  select count(*) into n from public.github_connections
   where user_id = '00000000-0000-4000-8000-0000000000a1';
  if n <> 0 then
    raise exception 'FAIL: user B can read A GitHub connection (rows=%)', n;
  end if;

  update public.scans set status = 'failed'
   where id = '00000000-0000-4000-8000-0000000005c1';
  if found then
    raise exception 'FAIL: user B updated A scan';
  end if;

  update public.findings set status = 'dismissed'
   where id = '00000000-0000-4000-8000-0000000005f1';
  if found then
    raise exception 'FAIL: user B updated A finding';
  end if;

  delete from public.scans
   where id = '00000000-0000-4000-8000-0000000005c1';
  if found then
    raise exception 'FAIL: user B deleted A scan';
  end if;

  begin
    insert into public.projects (owner_id, name)
    values ('00000000-0000-4000-8000-0000000000a1', 'Claimed by B');
    raise exception 'FAIL: user B inserted a project owned by A';
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.scans (user_id, owner, repo, status)
    values ('00000000-0000-4000-8000-0000000000a1', 'rls-owner', 'rls-repo', 'running');
    raise exception 'FAIL: user B inserted a scan owned by A';
  exception
    when insufficient_privilege then null;
  end;

  raise notice 'PASS: user B cannot read, change, delete or claim user A rows';
end
$$;

-- 5. Back to postgres: the data is intact, then roll the whole test back.
reset role;

do $$
declare
  n integer;
begin
  select count(*) into n from public.scans
   where id = '00000000-0000-4000-8000-0000000005c1' and status = 'complete';
  if n <> 1 then
    raise exception 'FAIL: A scan was changed or removed by the RLS test';
  end if;
  raise notice 'PASS: all RLS checks passed';
end
$$;

rollback;
