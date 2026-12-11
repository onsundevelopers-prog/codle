-- 005_findings_and_remediation.sql
-- Codle hosted schema — findings, finding history and repair attempts.
--
-- Mirrors the local `findings` table and adds the hosted-only columns that the
-- product needs: status, evidence, explanation and remediation history.
--
-- Severity values match backend/app/models.py:
-- critical | warning | suggestion | opportunity | vibe
--
-- Safe to re-run.

create table if not exists public.findings (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans (id) on delete cascade,
  rule_id text not null default 'ai-detected',
  severity text not null default 'suggestion'
    check (severity in ('critical', 'warning', 'suggestion', 'opportunity', 'vibe')),
  title text not null default '',
  message text not null default '',
  file_path text not null,
  line integer not null check (line >= 1),
  column_number integer not null default 0 check (column_number >= 0),
  end_line integer check (end_line is null or end_line >= line),
  end_column integer check (end_column is null or end_column >= 0),
  fingerprint text not null default '',
  evidence text,
  explanation text,
  suggested_fix text,
  confidence numeric(3, 2) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  status text not null default 'open'
    check (status in ('open', 'acknowledged', 'dismissed', 'fixed', 'reopened', 'ignored')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint findings_path_len check (char_length(file_path) between 1 and 500),
  constraint findings_unique_per_scan unique (scan_id, fingerprint, file_path, line, rule_id)
);

comment on table public.findings is
  'Evidence-backed finding. The browser reads these through RLS on the parent scan.';

drop trigger if exists findings_set_updated_at on public.findings;
create trigger findings_set_updated_at
  before update on public.findings
  for each row execute function public.set_updated_at();

-- Append-only history for finding status changes and remediation actions.
create table if not exists public.finding_events (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid not null references public.findings (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  event_type text not null
    check (event_type in (
      'created', 'acknowledged', 'dismissed', 'reopened', 'ignored',
      'repair_proposed', 'repair_applied', 'repair_rejected', 'repair_reverted'
    )),
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint finding_events_metadata_object check (jsonb_typeof(metadata) = 'object')
);

comment on table public.finding_events is
  'Append-only finding history. Clients may read and insert their own events.';

create index if not exists idx_finding_events_finding
  on public.finding_events (finding_id, created_at desc);

-- Each safe repair attempt. A patch is applied only after explicit user approval.
create table if not exists public.repair_attempts (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid references public.findings (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  file_path text not null,
  language text not null default '',
  patch text not null default '',
  status text not null default 'proposed'
    check (status in ('proposed', 'applied', 'rejected', 'failed_verification', 'reverted')),
  verification_error text,
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  reverted_at timestamptz,
  constraint repair_attempts_path_len check (char_length(file_path) between 1 and 500)
);

comment on table public.repair_attempts is
  'Safe repair record. The patch, verification result and final status are kept for audit.';

create index if not exists idx_repair_attempts_user
  on public.repair_attempts (user_id, created_at desc);
