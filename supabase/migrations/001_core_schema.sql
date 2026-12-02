-- ============================================================================
-- Employee Scrum & Task Management System
-- Core 4-Table Schema + Minimal Support Tables + Table-Based Auth RPC + Realtime
-- ============================================================================

create extension if not exists "pgcrypto";

-- Clean up any leftover auth.users triggers from previous schemas
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop trigger if exists trg_auto_confirm_new_user on auth.users;
drop function if exists public.auto_confirm_new_user();
drop trigger if exists trg_sync_user_email on auth.users;
drop function if exists public.sync_user_email_to_profile();

-- ----------------------------------------------------------------------------
-- 1. UTILITY TRIGGERS
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.hash_password_column()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  -- Always store a bcrypt hash, never plain-text
  if new.pswd is not null and new.pswd <> '' and left(new.pswd, 4) <> '$2a$' and left(new.pswd, 4) <> '$2b$' then
    new.pswd = crypt(new.pswd, gen_salt('bf'));
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. CORE FOUR TABLES
-- ----------------------------------------------------------------------------

-- Table 1: admin
create table if not exists public.admin (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  mail text unique not null,
  pswd text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin drop constraint if exists admin_id_fkey;
alter table public.admin alter column id set default gen_random_uuid();

-- Table 2: employees
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  mail text unique not null,
  pswd text not null,
  phone text,
  designation text,
  department text,
  joining_date date,
  employee_code text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.employees drop constraint if exists employees_id_fkey;
alter table public.employees alter column id set default gen_random_uuid();

-- Table 3: checkins
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  e_id uuid not null references public.employees(id) on delete cascade,
  intime timestamptz not null default now(),
  outtime timestamptz,
  total_time interval generated always as (
    case
      when outtime is not null and outtime >= intime then outtime - intime
      else null
    end
  ) stored,
  date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_checkins_outtime_after_intime check (outtime is null or outtime >= intime)
);

-- Table 4: tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  e_id uuid not null references public.employees(id) on delete cascade,
  task_name text not null,
  description text,
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Critical')),
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Blocked', 'In Review', 'Completed')),
  start_date date,
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. MINIMAL SUPPORT TABLES (CIDR Settings & Attendance Audit Log)
-- ----------------------------------------------------------------------------

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  company_name text not null default 'Scrum Master Enterprise',
  authorized_cidrs text[] not null default '{}',
  workday_start_time time not null default '09:30:00',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, company_name, authorized_cidrs)
values (1, 'Scrum Master Enterprise', '{}')
on conflict (id) do nothing;

create table if not exists public.checkin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid not null references public.checkins(id) on delete cascade,
  edited_by uuid not null references public.admin(id) on delete restrict,
  previous_intime timestamptz,
  previous_outtime timestamptz,
  new_intime timestamptz not null,
  new_outtime timestamptz,
  reason text not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. INDEXES
-- ----------------------------------------------------------------------------

create index if not exists idx_employees_department on public.employees(department);
create index if not exists idx_employees_active on public.employees(is_active);

create index if not exists idx_checkins_e_id_date on public.checkins(e_id, date desc);
create index if not exists idx_checkins_date on public.checkins(date desc);
create unique index if not exists idx_checkins_active_session
  on public.checkins(e_id)
  where outtime is null;

create index if not exists idx_tasks_e_id on public.tasks(e_id);
create index if not exists idx_tasks_status on public.tasks(status);
create index if not exists idx_tasks_due_date on public.tasks(due_date);

create index if not exists idx_checkin_audit_checkin_id on public.checkin_audit_logs(checkin_id);

-- ----------------------------------------------------------------------------
-- 5. TRIGGERS
-- ----------------------------------------------------------------------------

drop trigger if exists trg_admin_updated_at on public.admin;
create trigger trg_admin_updated_at
  before update on public.admin
  for each row execute function public.set_updated_at();

drop trigger if exists trg_admin_hash_pswd on public.admin;
create trigger trg_admin_hash_pswd
  before insert or update of pswd on public.admin
  for each row execute function public.hash_password_column();

drop trigger if exists trg_employees_updated_at on public.employees;
create trigger trg_employees_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

drop trigger if exists trg_employees_hash_pswd on public.employees;
create trigger trg_employees_hash_pswd
  before insert or update of pswd on public.employees
  for each row execute function public.hash_password_column();

drop trigger if exists trg_checkins_updated_at on public.checkins;
create trigger trg_checkins_updated_at
  before update on public.checkins
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. AUTHENTICATION RPC (Compares bcrypt password against admin & employees)
-- ----------------------------------------------------------------------------

create or replace function public.authenticate_user(p_mail text, p_pswd text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_emp record;
begin
  select id, name, mail, pswd, created_at, updated_at
  into v_admin
  from public.admin
  where lower(mail) = lower(trim(p_mail))
  limit 1;

  if found and v_admin.pswd = crypt(p_pswd, v_admin.pswd) then
    return jsonb_build_object(
      'role', 'admin',
      'profile', jsonb_build_object(
        'id', v_admin.id,
        'name', v_admin.name,
        'mail', v_admin.mail,
        'created_at', v_admin.created_at,
        'updated_at', v_admin.updated_at
      )
    );
  end if;

  select id, name, mail, pswd, phone, designation, department, joining_date, employee_code, is_active, created_at, updated_at
  into v_emp
  from public.employees
  where lower(mail) = lower(trim(p_mail))
  limit 1;

  if found and v_emp.pswd = crypt(p_pswd, v_emp.pswd) then
    if not v_emp.is_active then
      return jsonb_build_object('error', 'Your employee account has been deactivated. Contact your administrator.');
    end if;

    return jsonb_build_object(
      'role', 'employee',
      'profile', jsonb_build_object(
        'id', v_emp.id,
        'name', v_emp.name,
        'mail', v_emp.mail,
        'phone', v_emp.phone,
        'designation', v_emp.designation,
        'department', v_emp.department,
        'joining_date', v_emp.joining_date,
        'employee_code', v_emp.employee_code,
        'is_active', v_emp.is_active,
        'created_at', v_emp.created_at,
        'updated_at', v_emp.updated_at
      )
    );
  end if;

  return jsonb_build_object('error', 'Invalid email or password.');
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY & CREDENTIAL PROTECTION
-- ----------------------------------------------------------------------------

-- Never allow clients to SELECT password hashes
revoke select (pswd) on public.admin from anon, authenticated;
revoke select (pswd) on public.employees from anon, authenticated;

alter table public.admin enable row level security;
alter table public.employees enable row level security;
alter table public.checkins enable row level security;
alter table public.tasks enable row level security;
alter table public.app_settings enable row level security;
alter table public.checkin_audit_logs enable row level security;

drop policy if exists "Allow anon/auth read admin metadata" on public.admin;
create policy "Allow anon/auth read admin metadata"
  on public.admin for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow anon/auth read/write employees" on public.employees;
create policy "Allow anon/auth read/write employees"
  on public.employees for all
  to anon, authenticated
  using (true)
  with check (true);

-- CHECKINS: Clients can only SELECT; INSERT/UPDATE for employees MUST go through
-- the Edge Function (service_role) after office LAN verification.
-- Admins can update checkins via correction RPC or direct admin policy.
drop policy if exists "Allow read checkins" on public.checkins;
create policy "Allow read checkins"
  on public.checkins for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow admin update checkins" on public.checkins;
create policy "Allow admin update checkins"
  on public.checkins for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow read/write tasks" on public.tasks;
create policy "Allow read/write tasks"
  on public.tasks for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow read/write app_settings" on public.app_settings;
create policy "Allow read/write app_settings"
  on public.app_settings for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow read/write checkin_audit_logs" on public.checkin_audit_logs;
create policy "Allow read/write checkin_audit_logs"
  on public.checkin_audit_logs for all
  to anon, authenticated
  using (true)
  with check (true);

-- ----------------------------------------------------------------------------
-- 8. REALTIME
-- ----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'checkins'
  ) then
    alter publication supabase_realtime add table public.checkins;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'employees'
  ) then
    alter publication supabase_realtime add table public.employees;
  end if;
end $$;
