-- 003_github_integrations.sql
-- Codle hosted schema — GitHub OAuth connections and selected repositories.
--
-- Mirrors the local SQLite tables `github_connections` and `oauth_states`,
-- plus `connected_repositories` for repository selection.
--
-- Secrets: token_ciphertext holds an encrypted GitHub token. It is never
-- readable by the browser. Only the service role may read or write it.
--
-- Safe to re-run.

create table if not exists public.github_connections (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  github_id bigint not null,
  login text not null,
  token_ciphertext text not null,
  scopes text not null default '',
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint github_connections_login_len check (char_length(login) between 1 and 100),
  constraint github_connections_github_id_unique unique (github_id)
);

comment on table public.github_connections is
  'One GitHub grant per Codle user. token_ciphertext is encrypted at rest and is service-role only.';
comment on column public.github_connections.token_ciphertext is
  'Encrypted OAuth token. Never select this column in client code.';

drop trigger if exists github_connections_set_updated_at on public.github_connections;
create trigger github_connections_set_updated_at
  before update on public.github_connections
  for each row execute function public.set_updated_at();

-- Repositories the user chose to connect. Safe for the browser to read.
create table if not exists public.connected_repositories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  github_repo_id bigint not null,
  owner text not null,
  name text not null,
  full_name text not null,
  private boolean not null default false,
  default_branch text not null default 'main',
  is_selected boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint connected_repositories_full_name_unique unique (user_id, full_name),
  constraint connected_repositories_github_repo_unique unique (user_id, github_repo_id),
  constraint connected_repositories_owner_len check (char_length(owner) between 1 and 100),
  constraint connected_repositories_name_len check (char_length(name) between 1 and 100)
);

comment on table public.connected_repositories is
  'GitHub repositories the user authorized Codle to scan.';

drop trigger if exists connected_repositories_set_updated_at on public.connected_repositories;
create trigger connected_repositories_set_updated_at
  before update on public.connected_repositories
  for each row execute function public.set_updated_at();

-- One-time OAuth states. The backend creates and consumes these.
-- A state must be single-use and short-lived; the local backend expires it in 10 minutes.
create table if not exists public.oauth_states (
  state text primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  constraint oauth_states_state_len check (char_length(state) between 16 and 200)
);

comment on table public.oauth_states is
  'Single-use OAuth state. No client access: service role only.';

create index if not exists idx_oauth_states_created_at
  on public.oauth_states (created_at);
