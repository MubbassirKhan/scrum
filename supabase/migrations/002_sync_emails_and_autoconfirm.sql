-- Migration 002: Sync all auth.users emails with public.profiles and auto-confirm emails
-- Run this in Supabase SQL Editor to resolve "Email not confirmed" and sync existing accounts.

-- 1. Confirm all existing unconfirmed users in auth.users
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where email_confirmed_at is null;

-- 2. Sync all existing auth.users into public.profiles
insert into public.profiles (id, email, full_name, role, department, job_title)
select
  u.id,
  u.email,
  coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)),
  case
    when u.raw_user_meta_data->>'role' in ('admin', 'employee') then u.raw_user_meta_data->>'role'
    else 'employee'
  end,
  coalesce(nullif(u.raw_user_meta_data->>'department', ''), 'Engineering'),
  coalesce(
    nullif(u.raw_user_meta_data->>'job_title', ''),
    case when u.raw_user_meta_data->>'role' = 'admin' then 'Team Lead' else 'Software Engineer' end
  )
from auth.users u
on conflict (id) do update
set email = excluded.email;

-- 3. Auto-confirm new signups so users can sign in immediately without email link verification
create or replace function public.auto_confirm_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_auto_confirm_new_user on auth.users;
create trigger trg_auto_confirm_new_user
  before insert on auth.users
  for each row execute function public.auto_confirm_new_user();

-- 4. Keep public.profiles.email synced whenever auth.users.email is updated
create or replace function public.sync_user_email_to_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set email = new.email,
      updated_at = now()
  where id = new.id;
  return new;
end;
$$;

drop trigger if exists trg_sync_user_email on auth.users;
create trigger trg_sync_user_email
  after update of email on auth.users
  for each row execute function public.sync_user_email_to_profile();
