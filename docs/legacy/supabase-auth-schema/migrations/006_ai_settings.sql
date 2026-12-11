-- 006_ai_settings.sql
-- Codle hosted schema — BYOK AI settings, usage, audit events and job records.
--
-- key_ciphertext contains an encrypted user API key. It is written and read by
-- the service role only. A plaintext key must never be stored or returned.
--
-- Provider values match the AI layer: gemini | openai | anthropic | xai | local.
-- The `local` provider needs no key (Ollama or another OpenAI-compatible server).
--
-- Safe to re-run.

create table if not exists public.ai_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null
    check (provider in ('gemini', 'openai', 'anthropic', 'xai', 'local')),
  model text not null default '',
  base_url text,
  key_ciphertext text,
  key_hint text,
  is_default boolean not null default false,
  last_tested_at timestamptz,
  last_test_ok boolean,
  last_test_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_settings_provider_unique unique (user_id, provider),
  constraint ai_settings_local_no_key check (provider <> 'local' or key_ciphertext is null),
  constraint ai_settings_model_len check (char_length(model) <= 200)
);

comment on table public.ai_settings is
  'Per-user AI provider settings. Keys are encrypted; local providers carry no key.';
comment on column public.ai_settings.key_ciphertext is
  'Encrypted API key. Service role only. Never expose to the browser.';

drop trigger if exists ai_settings_set_updated_at on public.ai_settings;
create trigger ai_settings_set_updated_at
  before update on public.ai_settings
  for each row execute function public.set_updated_at();

-- Monthly usage counters for plan limits.
create table if not exists public.usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  scan_requests integer not null default 0 check (scan_requests >= 0),
  ai_requests integer not null default 0 check (ai_requests >= 0),
  tokens_used bigint not null default 0 check (tokens_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint usage_records_period check (period_end >= period_start),
  constraint usage_records_unique unique (user_id, period_start)
);

comment on table public.usage_records is
  'Usage per billing period. Written by the service role.';

drop trigger if exists usage_records_set_updated_at on public.usage_records;
create trigger usage_records_set_updated_at
  before update on public.usage_records
  for each row execute function public.set_updated_at();

-- Audit trail. Append-only; users may read their own rows and cannot write.
create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  actor_type text not null default 'user'
    check (actor_type in ('user', 'service', 'system')),
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_events_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint audit_events_action_len check (char_length(action) between 1 and 120)
);

comment on table public.audit_events is
  'Append-only audit trail. Only the service role inserts rows.';

-- Queued work for scans and other long jobs. One row per job attempt.
create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  scan_id uuid references public.scans (id) on delete set null,
  job_type text not null default 'repository_scan'
    check (job_type in ('repository_scan', 'schema_scan', 'ai_review', 'retention')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'complete', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 20),
  error text,
  scheduled_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint background_jobs_finish_after_start check (finished_at is null or started_at is null or finished_at >= started_at)
);

comment on table public.background_jobs is
  'Queue record for scans. The worker claims rows and updates status with the service role.';

drop trigger if exists background_jobs_set_updated_at on public.background_jobs;
create trigger background_jobs_set_updated_at
  before update on public.background_jobs
  for each row execute function public.set_updated_at();
