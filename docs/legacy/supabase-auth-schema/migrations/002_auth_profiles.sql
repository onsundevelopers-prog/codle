-- 002_auth_profiles.sql
-- Codle hosted schema — Supabase Auth to profile bridge and account settings.
--
-- Creates a profile automatically when a Supabase Auth user is created, keeps
-- the email in sync, and backfills users that already exist.
--
-- Safe to re-run. No existing row is deleted.

-- 1. Bootstrap a profile for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name, picture, github_login)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(new.raw_user_meta_data ->> 'user_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(new.raw_user_meta_data ->> 'user_name', '')
  )
  on conflict (id) do update set
    email = excluded.email,
    name = case when public.profiles.name = '' then excluded.name else public.profiles.name end,
    picture = coalesce(public.profiles.picture, excluded.picture),
    github_login = coalesce(public.profiles.github_login, excluded.github_login),
    updated_at = now();
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Keep the profile email in sync when Supabase Auth changes it.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set email = coalesce(new.email, ''),
      updated_at = now()
  where id = new.id;
  return new;
end;
$$;

revoke all on function public.handle_user_email_change() from public;

drop trigger if exists on_auth_user_email_change on auth.users;
create trigger on_auth_user_email_change
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- 3. Backfill profiles for auth users created before this migration.
insert into public.profiles (id, email, name, picture, github_login)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''),
    nullif(u.raw_user_meta_data ->> 'user_name', ''),
    split_part(coalesce(u.email, ''), '@', 1)
  ),
  nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
  nullif(u.raw_user_meta_data ->> 'user_name', '')
from auth.users u
on conflict (id) do nothing;

-- 4. Account settings that are separate from UI preferences.
create table if not exists public.account_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  product_updates boolean not null default false,
  security_alerts boolean not null default true,
  deletion_requested_at timestamptz,
  export_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.account_settings is
  'Account-level switches. Account deletion is executed by the service role, not the browser.';

drop trigger if exists account_settings_set_updated_at on public.account_settings;
create trigger account_settings_set_updated_at
  before update on public.account_settings
  for each row execute function public.set_updated_at();
