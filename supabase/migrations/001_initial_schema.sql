-- Scrum Master – Employee Task & Attendance Management System
-- Initial Database Schema, Indexes, Triggers, RLS Policies, and Realtime

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. HELPER FUNCTIONS
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role text not null default 'employee' check (role in ('admin', 'employee')),
  department text default 'Engineering',
  job_title text default 'Software Engineer',
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  lead_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Critical')),
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Blocked', 'In Review', 'Completed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  team_id uuid references public.teams(id) on delete set null,
  start_date date,
  due_date date,
  estimated_hours numeric(6, 2) default 0,
  actual_hours numeric(6, 2) default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_daily_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  update_date date not null default current_date,
  worked_on text not null,
  pending_work text,
  blockers text,
  status_snapshot text not null check (status_snapshot in ('To Do', 'In Progress', 'Blocked', 'In Review', 'Completed')),
  hours_spent numeric(5, 2) default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null default current_date,
  check_in timestamptz not null default now(),
  check_out timestamptz,
  total_minutes integer default 0,
  status text not null default 'Checked In' check (status in ('Checked In', 'Checked Out', 'Incomplete')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'task', 'blocker', 'attendance', 'comment')),
  related_task_id uuid references public.tasks(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. INDEXES
-- ============================================================================

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_team_members_user on public.team_members(user_id);
create index if not exists idx_team_members_team on public.team_members(team_id);

create index if not exists idx_tasks_assigned_to on public.tasks(assigned_to);
create index if not exists idx_tasks_status on public.tasks(status);
create index if not exists idx_tasks_due_date on public.tasks(due_date);
create index if not exists idx_tasks_team_id on public.tasks(team_id);

create index if not exists idx_daily_updates_task_id on public.task_daily_updates(task_id);
create index if not exists idx_daily_updates_user_date on public.task_daily_updates(user_id, update_date desc);

create index if not exists idx_task_comments_task_id on public.task_comments(task_id);

create index if not exists idx_attendance_user_date on public.attendance(user_id, work_date desc);
create unique index if not exists idx_attendance_active_checkin
  on public.attendance(user_id)
  where check_out is null;

create index if not exists idx_notifications_user_unread
  on public.notifications(user_id, is_read, created_at desc);

-- ============================================================================
-- 4. TRIGGERS & AUTH PROFILE SYNC
-- ============================================================================

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_teams_updated_at on public.teams;
create trigger trg_teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists trg_task_comments_updated_at on public.task_comments;
create trigger trg_task_comments_updated_at
  before update on public.task_comments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_attendance_updated_at on public.attendance;
create trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

-- Automatically create profile on Supabase Auth user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role', 'employee');
  if requested_role not in ('admin', 'employee') then
    requested_role := 'employee';
  end if;

  insert into public.profiles (id, email, full_name, role, department, job_title)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
    requested_role,
    coalesce(nullif(new.raw_user_meta_data->>'department', ''), 'Engineering'),
    coalesce(nullif(new.raw_user_meta_data->>'job_title', ''), case when requested_role = 'admin' then 'Team Lead' else 'Software Engineer' end)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 5. SECURITY DEFINER ROLE CHECKS
-- ============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tasks enable row level security;
alter table public.task_daily_updates enable row level security;
alter table public.task_comments enable row level security;
alter table public.attendance enable row level security;
alter table public.notifications enable row level security;

-- PROFILES
drop policy if exists "Profiles readable by authenticated users" on public.profiles;
create policy "Profiles readable by authenticated users"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Admins can manage all profiles" on public.profiles;
create policy "Admins can manage all profiles"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- TEAMS
drop policy if exists "Teams readable by authenticated users" on public.teams;
create policy "Teams readable by authenticated users"
  on public.teams for select
  to authenticated
  using (true);

drop policy if exists "Admins can manage teams" on public.teams;
create policy "Admins can manage teams"
  on public.teams for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- TEAM MEMBERS
drop policy if exists "Team members readable by authenticated users" on public.team_members;
create policy "Team members readable by authenticated users"
  on public.team_members for select
  to authenticated
  using (true);

drop policy if exists "Admins can manage team members" on public.team_members;
create policy "Admins can manage team members"
  on public.team_members for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- TASKS
drop policy if exists "Admins can manage all tasks" on public.tasks;
create policy "Admins can manage all tasks"
  on public.tasks for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Employees can view their tasks or team tasks" on public.tasks;
create policy "Employees can view their tasks or team tasks"
  on public.tasks for select
  to authenticated
  using (
    assigned_to = auth.uid()
    or created_by = auth.uid()
    or exists (
      select 1 from public.team_members tm
      where tm.team_id = tasks.team_id and tm.user_id = auth.uid()
    )
  );

drop policy if exists "Employees can create own tasks" on public.tasks;
create policy "Employees can create own tasks"
  on public.tasks for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and (assigned_to is null or assigned_to = auth.uid())
  );

drop policy if exists "Employees can update assigned or created tasks" on public.tasks;
create policy "Employees can update assigned or created tasks"
  on public.tasks for update
  to authenticated
  using (assigned_to = auth.uid() or created_by = auth.uid())
  with check (assigned_to = auth.uid() or created_by = auth.uid());

-- TASK DAILY UPDATES (Append-only historical log)
drop policy if exists "Admins can view all daily updates" on public.task_daily_updates;
create policy "Admins can view all daily updates"
  on public.task_daily_updates for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Employees can view updates for accessible tasks" on public.task_daily_updates;
create policy "Employees can view updates for accessible tasks"
  on public.task_daily_updates for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.tasks t
      where t.id = task_daily_updates.task_id
        and (t.assigned_to = auth.uid() or t.created_by = auth.uid())
    )
  );

drop policy if exists "Users can insert own daily updates" on public.task_daily_updates;
create policy "Users can insert own daily updates"
  on public.task_daily_updates for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1 from public.tasks t
        where t.id = task_daily_updates.task_id
          and (t.assigned_to = auth.uid() or t.created_by = auth.uid())
      )
    )
  );

-- TASK COMMENTS
drop policy if exists "Users can view comments on accessible tasks" on public.task_comments;
create policy "Users can view comments on accessible tasks"
  on public.task_comments for select
  to authenticated
  using (
    public.is_admin()
    or user_id = auth.uid()
    or exists (
      select 1 from public.tasks t
      where t.id = task_comments.task_id
        and (t.assigned_to = auth.uid() or t.created_by = auth.uid())
    )
  );

drop policy if exists "Users can add comments to accessible tasks" on public.task_comments;
create policy "Users can add comments to accessible tasks"
  on public.task_comments for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1 from public.tasks t
        where t.id = task_comments.task_id
          and (t.assigned_to = auth.uid() or t.created_by = auth.uid())
      )
    )
  );

-- ATTENDANCE
drop policy if exists "Admins can view and manage all attendance" on public.attendance;
create policy "Admins can view and manage all attendance"
  on public.attendance for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Employees can view own attendance" on public.attendance;
create policy "Employees can view own attendance"
  on public.attendance for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Employees can check in" on public.attendance;
create policy "Employees can check in"
  on public.attendance for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Employees can check out own attendance" on public.attendance;
create policy "Employees can check out own attendance"
  on public.attendance for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- NOTIFICATIONS
drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Authenticated users can create notifications" on public.notifications;
create policy "Authenticated users can create notifications"
  on public.notifications for insert
  to authenticated
  with check (true);

-- ============================================================================
-- 7. REALTIME PUBLICATION
-- ============================================================================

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
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'task_daily_updates'
  ) then
    alter publication supabase_realtime add table public.task_daily_updates;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'task_comments'
  ) then
    alter publication supabase_realtime add table public.task_comments;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'attendance'
  ) then
    alter publication supabase_realtime add table public.attendance;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
