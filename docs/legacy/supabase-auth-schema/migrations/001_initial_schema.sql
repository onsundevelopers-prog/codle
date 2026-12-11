-- 001_initial_schema.sql
-- Codle hosted schema — base identity and preferences.
--
-- Target: Supabase PostgreSQL (Auth enabled). Run in the Supabase SQL Editor
-- with the postgres role, or with `supabase db push` in migration order.
--
-- Ownership model: profiles.id is the Supabase Auth user id (auth.uid()).
-- The local SQLite backend uses its own text ids; see supabase/README.md.
--
-- This migration is additive and safe to re-run.

-- UUID defaults use gen_random_uuid(), which is built into PostgreSQL 13+
-- and needs no extension on Supabase. No secret is generated in SQL.

-- Shared updated_at trigger. Keeps every table on one clock policy.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;

-- 1. Profiles: one row per Supabase Auth user. Mirrors the local `users` table.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  name text not null default '',
  picture text,
  plan text not null default 'free'
    check (plan in ('free', 'pro', 'team', 'enterprise')),
  github_login text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Codle public profile for one Supabase Auth user. Secrets never live here.';

-- Compatibility: a new project may already hold a minimal public.profiles
-- table (id, email, role, created_at, updated_at). Extend it in place.
-- Nothing is dropped and no row is changed.
alter table public.profiles add column if not exists name text not null default '';
alter table public.profiles add column if not exists picture text;
alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles add column if not exists github_login text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_plan_check'
  ) then
    alter table public.profiles
      add constraint profiles_plan_check
      check (plan in ('free', 'pro', 'team', 'enterprise'));
  end if;
end $$;

-- Add the auth.users link only when no foreign key exists yet. An older
-- profiles table may hold rows that are not auth users, so a failure here is
-- reported, not fatal.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'f'
  ) then
    begin
      alter table public.profiles
        add constraint profiles_id_fkey
        foreign key (id) references auth.users (id) on delete cascade;
    exception when others then
      raise notice 'profiles foreign key not added: %', sqlerrm;
    end;
  end if;
end $$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. User preferences: UI and default AI choices. No secrets.
create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  theme text not null default 'system'
    check (theme in ('system', 'light', 'dark')),
  locale text not null default 'en',
  default_ai_provider text
    check (default_ai_provider is null
      or default_ai_provider in ('gemini', 'openai', 'anthropic', 'xai', 'local')),
  default_ai_model text,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_preferences_shape check (jsonb_typeof(preferences) = 'object')
);

comment on table public.user_preferences is
  'Per-user UI and AI defaults. API keys are stored in ai_settings, encrypted.';

drop trigger if exists user_preferences_set_updated_at on public.user_preferences;
create trigger user_preferences_set_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();
