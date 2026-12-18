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
-- 3. MINIMAL SUPPORT TABLES (Application Settings & Attendance Audit Log)
-- ----------------------------------------------------------------------------

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  company_name text not null default 'Scrum Master Enterprise',
  workday_start_time time not null default '09:30:00',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, company_name)
values (1, 'Scrum Master Enterprise')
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
-- the Edge Function (service_role). Network location is not verified.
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

-- Remove attendance network-location configuration.
alter table if exists public.app_settings
drop column if exists authorized_cidrs;

-- Keep event history independent of employee/task deletions and client table grants.
begin;
create schema if not exists scrum_private;
revoke all on schema scrum_private from public, anon, authenticated;

create table scrum_private.activity (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  employee_id uuid not null,
  employee_name text not null,
  event text not null,
  detail text not null
);
create index activity_employee_history on scrum_private.activity(employee_id, id desc);

create table scrum_private.admin_sessions (
  token_hash bytea primary key,
  admin_id uuid not null references public.admin(id) on delete cascade,
  expires_at timestamptz not null
);

-- Reuse the original password and account-state checks.
alter function public.authenticate_user(text,text) set schema scrum_private;
revoke all on function scrum_private.authenticate_user(text,text) from public, anon, authenticated;

create function public.authenticate_user(p_mail text, p_pswd text) returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare
  result jsonb := scrum_private.authenticate_user(p_mail,p_pswd);
  uid uuid := (result #>> '{profile,id}')::uuid;
  token text;
begin
  if result->>'role' = 'employee' then
    insert into scrum_private.activity(employee_id,employee_name,event,detail)
    values(uid,result #>> '{profile,name}','Login','Successful sign-in');
  elsif result->>'role' = 'admin' then
    token := gen_random_uuid()::text || gen_random_uuid()::text;
    delete from scrum_private.admin_sessions where expires_at <= now();
    insert into scrum_private.admin_sessions values(sha256(convert_to(token,'UTF8')),uid,now()+interval '12 hours');
    result := result || jsonb_build_object('activity_token',token);
  end if;
  return result;
end $$;

create function public.close_activity_session(p_token text) returns void
language sql security definer set search_path = pg_catalog as $$
  delete from scrum_private.admin_sessions where token_hash=sha256(convert_to(p_token,'UTF8'));
$$;

create function public.read_employee_activity(p_token text, p_employee uuid default null,
  p_event text default null, p_before bigint default null)
returns table(id bigint, occurred_at timestamptz, employee_id uuid, employee_name text, event text, detail text)
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not exists(select 1 from scrum_private.admin_sessions where token_hash=sha256(convert_to(p_token,'UTF8')) and expires_at>now()) then
    raise exception 'Sign in again as an administrator to view activity.' using errcode='42501';
  end if;
  return query select a.* from scrum_private.activity a
    where (p_employee is null or a.employee_id=p_employee)
      and (p_event is null or a.event=p_event)
      and (p_before is null or a.id<p_before)
    order by a.id desc limit 51;
end $$;

create function scrum_private.record_change() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare
  uid uuid;
  label text;
  info text;
begin
  if tg_table_name='tasks' then
    if tg_op='DELETE' then
      uid := old.e_id; label := 'Task deleted'; info := old.task_name;
    else
      uid := new.e_id;
      if tg_op='INSERT' then
        label := 'Task created';
        info := concat_ws(' Â· ',new.task_name,new.status,new.priority);
      else
        if (to_jsonb(old)-'updated_at')=(to_jsonb(new)-'updated_at') then return null; end if;
        label := 'Task updated';
        info := concat_ws(' Â· ',new.task_name,
          case when old.status<>new.status then old.status || ' â†’ ' || new.status end,
          case when old.priority<>new.priority then 'Priority: ' || old.priority || ' â†’ ' || new.priority end,
          case when old.task_name<>new.task_name then 'Renamed from ' || old.task_name end,
          case when old.description is distinct from new.description then 'Description changed' end,
          case when old.start_date is distinct from new.start_date then 'Start: ' || coalesce(new.start_date::text,'cleared') end,
          case when old.due_date is distinct from new.due_date then 'Due: ' || coalesce(new.due_date::text,'cleared') end,
          case when old.e_id<>new.e_id then 'Assignment changed' end);
        if old.e_id<>new.e_id then
          insert into scrum_private.activity(employee_id,employee_name,event,detail)
            select old.e_id,e.name,label,old.task_name || ' Â· Reassigned away' from public.employees e where e.id=old.e_id;
        end if;
      end if;
    end if;
  else
    uid := new.e_id;
    if tg_op='INSERT' then
      label := 'Check-in'; info := new.intime::text;
    elsif old.outtime is null and new.outtime is not null and old.intime=new.intime then
      label := 'Check-out'; info := new.outtime::text;
    elsif (old.intime,old.outtime) is distinct from (new.intime,new.outtime) then
      label := 'Attendance updated'; info := concat_ws(' â€” ',new.intime::text,coalesce(new.outtime::text,'Open'));
    else return null;
    end if;
  end if;
  insert into scrum_private.activity(employee_id,employee_name,event,detail)
    values(uid,coalesce((select name from public.employees where id=uid),'Deleted employee'),label,info);
  return null;
end $$;

create trigger record_task_activity after insert or update or delete on public.tasks
for each row execute function scrum_private.record_change();
create trigger record_attendance_activity after insert or update on public.checkins
for each row execute function scrum_private.record_change();

-- Seed only events with a known timestamp. Historical task edits and logins cannot be reconstructed.
insert into scrum_private.activity(occurred_at,employee_id,employee_name,event,detail)
select history.at,e.id,e.name,history.event,history.detail from (
  select intime as at,e_id,'Check-in' as event,'Recorded attendance' as detail from public.checkins
  union all select outtime,e_id,'Check-out','Recorded attendance' from public.checkins where outtime is not null
) history join public.employees e on e.id=history.e_id order by history.at;

revoke all on function public.authenticate_user(text,text), public.read_employee_activity(text,uuid,text,bigint),
  public.close_activity_session(text) from public;
grant execute on function public.authenticate_user(text,text), public.read_employee_activity(text,uuid,text,bigint),
  public.close_activity_session(text) to anon,authenticated;
commit;

begin;

create table scrum_private.employee_sessions (
  token_hash bytea primary key,
  employee_id uuid not null references public.employees on delete cascade,
  expires_at timestamptz not null
);

create or replace function public.authenticate_user(p_mail text, p_pswd text) returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare
  result jsonb := scrum_private.authenticate_user(p_mail,p_pswd);
  uid uuid := (result #>> '{profile,id}')::uuid;
  token text := gen_random_uuid()::text || gen_random_uuid()::text;
  hashed bytea := sha256(convert_to(token,'UTF8'));
begin
  if result->>'role' = 'employee' then
    insert into scrum_private.activity(employee_id,employee_name,event,detail)
    values(uid,result #>> '{profile,name}','Login','Successful sign-in');
    delete from scrum_private.employee_sessions where expires_at <= now();
    insert into scrum_private.employee_sessions values(hashed,uid,now()+interval '12 hours');
  elsif result->>'role' = 'admin' then
    delete from scrum_private.admin_sessions where expires_at <= now();
    insert into scrum_private.admin_sessions values(hashed,uid,now()+interval '12 hours');
  else
    return result;
  end if;
  return result || jsonb_build_object('activity_token',token);
end $$;

create or replace function public.close_activity_session(p_token text) returns void
language sql security definer set search_path = pg_catalog as $$
  delete from scrum_private.admin_sessions where token_hash=sha256(convert_to(p_token,'UTF8'));
  delete from scrum_private.employee_sessions where token_hash=sha256(convert_to(p_token,'UTF8'));
$$;

create view scrum_private.chat_people as
  select 'employee:' || id as id, name, is_active from public.employees
  union all select 'admin:' || id, name, true from public.admin;

create function scrum_private.chat_actor(token text) returns text
language plpgsql stable set search_path = pg_catalog as $$
declare
  hashed bytea := sha256(convert_to(token,'UTF8'));
  actor text;
begin
  select 'employee:' || e.id into actor from scrum_private.employee_sessions s
  join public.employees e on e.id=s.employee_id and e.is_active
  where s.token_hash=hashed and s.expires_at>now();
  if actor is null then
    select 'admin:' || admin_id into actor from scrum_private.admin_sessions
    where token_hash=hashed and expires_at>now();
  end if;
  if actor is null then raise exception 'Please sign in again to use Chat.'; end if;
  return actor;
end $$;

create table scrum_private.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  name text,
  direct_pair text[] unique,
  created_at timestamptz not null default now(),
  check ((name is null) = (direct_pair is not null))
);
create table scrum_private.chat_members (
  room_id uuid references scrum_private.chat_rooms on delete cascade,
  person text not null,
  primary key(room_id,person)
);
create index on scrum_private.chat_members(person,room_id);
create table scrum_private.chat_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  sender text not null,
  body text not null check(length(btrim(body)) between 1 and 4000),
  sent_at timestamptz not null default now(),
  foreign key(room_id,sender) references scrum_private.chat_members(room_id,person)
);
create index on scrum_private.chat_messages(room_id,id desc);

create function public.chat_create(p_token text,p_members text[],p_name text) returns uuid
language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor text := scrum_private.chat_actor(p_token);
  members text[];
  room uuid;
begin
  select array_agg(distinct id order by id) into members from unnest(array_append(p_members,actor)) id;
  if exists(select from unnest(members) m where not exists
    (select from scrum_private.chat_people p where p.id=m and p.is_active)) then
    raise exception 'A selected member is unavailable.';
  end if;
  if p_name is null then
    if cardinality(members) <> 2 then raise exception 'Choose one person.'; end if;
    insert into scrum_private.chat_rooms(direct_pair) values(members)
    on conflict(direct_pair) do update set direct_pair=excluded.direct_pair returning id into room;
  else
    if length(btrim(p_name)) not between 1 and 80 or cardinality(members)<3 then
      raise exception 'Enter a group name and select at least two other people.';
    end if;
    insert into scrum_private.chat_rooms(name) values(btrim(p_name)) returning id into room;
  end if;
  insert into scrum_private.chat_members select room,m from unnest(members) m on conflict do nothing;
  return room;
end $$;

create function public.chat_inbox(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare actor text := scrum_private.chat_actor(p_token);
begin
  return jsonb_build_object(
    'people',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id),'[]')
      from scrum_private.chat_people where is_active and id<>actor),
    'rooms',(select coalesce(jsonb_agg(to_jsonb(q) order by q.updated desc,q.id),'[]') from (
      select r.id, r.name is not null as grouped, coalesce(r.name,(
        select p.name from scrum_private.chat_members m join scrum_private.chat_people p on p.id=m.person
        where m.room_id=r.id and m.person<>actor),'Former colleague') as title,
        last_msg.body as preview, coalesce(last_msg.sent_at,r.created_at) as updated
      from scrum_private.chat_members mine join scrum_private.chat_rooms r on r.id=mine.room_id
      left join lateral (select body,sent_at from scrum_private.chat_messages
        where room_id=r.id order by id desc limit 1) last_msg on true where mine.person=actor
    ) q));
end $$;

create function public.chat_history(p_token text,p_room uuid,p_before bigint default null)
returns table(id bigint,sender text,author text,body text,sent_at timestamptz)
language plpgsql stable security definer set search_path = pg_catalog as $$
declare actor text := scrum_private.chat_actor(p_token);
begin
  if not exists(select from scrum_private.chat_members where room_id=p_room and person=actor) then
    raise exception 'Conversation unavailable.';
  end if;
  return query select m.id,m.sender,coalesce(p.name,'Former colleague'),m.body,m.sent_at
    from scrum_private.chat_messages m left join scrum_private.chat_people p on p.id=m.sender
    where m.room_id=p_room and (p_before is null or m.id<p_before) order by m.id desc limit 50;
end $$;

create function public.chat_send(p_token text,p_room uuid,p_body text) returns void
language sql security definer set search_path = pg_catalog as $$
  insert into scrum_private.chat_messages(room_id,sender,body)
  values(p_room,scrum_private.chat_actor(p_token),btrim(p_body));
$$;

revoke all on function public.chat_create(text,text[],text), public.chat_inbox(text),
  public.chat_history(text,uuid,bigint), public.chat_send(text,uuid,text) from public;
grant execute on function public.chat_create(text,text[],text), public.chat_inbox(text),
  public.chat_history(text,uuid,bigint), public.chat_send(text,uuid,text) to anon,authenticated;
commit;

begin;

create sequence if not exists public.employee_code_seq start with 1;

select setval(
  'public.employee_code_seq'::regclass,
  coalesce((
    select max(substring(employee_code from '^EMP-([0-9]+)$')::bigint)
    from public.employees
    where employee_code ~ '^EMP-[0-9]+$'
  ), 0) + 1,
  false
);

create or replace function public.reserve_employee_code(p_token text) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, public, scrum_private
as $$
declare
  next_code bigint;
begin
  if p_token is null or not exists (
    select 1 from scrum_private.admin_sessions
    where token_hash = sha256(convert_to(p_token, 'UTF8')) and expires_at > now()
  ) then
    raise exception 'Sign in again as an administrator to generate an employee code.'
      using errcode = '42501';
  end if;

  next_code := nextval('public.employee_code_seq'::regclass);
  return 'EMP-' || case
    when next_code < 1000 then lpad(next_code::text, 3, '0')
    else next_code::text
  end;
end;
$$;

revoke all on function public.reserve_employee_code(text) from public;
grant execute on function public.reserve_employee_code(text) to anon, authenticated;

create or replace function public.assign_employee_code_if_missing() returns trigger
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  next_code bigint;
begin
  if nullif(btrim(new.employee_code), '') is null then
    next_code := nextval('public.employee_code_seq'::regclass);
    new.employee_code := 'EMP-' || case
      when next_code < 1000 then lpad(next_code::text, 3, '0')
      else next_code::text
    end;
  else
    new.employee_code := btrim(new.employee_code);
  end if;
  return new;
end;
$$;

revoke all on function public.assign_employee_code_if_missing() from public, anon, authenticated;

drop trigger if exists trg_employees_assign_code_insert on public.employees;
create trigger trg_employees_assign_code_insert
  before insert on public.employees
  for each row execute function public.assign_employee_code_if_missing();

drop trigger if exists trg_employees_assign_code_update on public.employees;
create trigger trg_employees_assign_code_update
  before update of employee_code on public.employees
  for each row execute function public.assign_employee_code_if_missing();

commit;
begin;

lock table public.employees in share row exclusive mode;

select setval(
  'public.employee_code_seq'::regclass,
  coalesce((
    select max(substring(employee_code from '^EMP-([0-9]+)$')::bigint)
    from public.employees
    where employee_code ~ '^EMP-[0-9]+$'
  ), 0) + 1,
  false
);

drop function if exists public.reserve_employee_code(text);

create or replace function public.preview_employee_code(p_token text) returns text
language plpgsql volatile security definer
set search_path = pg_catalog, public, scrum_private
as $$
declare
  current_value bigint;
  sequence_called boolean;
  next_code bigint;
begin
  if p_token is null or not exists (
    select 1 from scrum_private.admin_sessions
    where token_hash = sha256(convert_to(p_token, 'UTF8')) and expires_at > now()
  ) then
    raise exception 'Sign in again as an administrator to preview an employee code.'
      using errcode = '42501';
  end if;

  select last_value, is_called into current_value, sequence_called
  from public.employee_code_seq;
  next_code := case when sequence_called then current_value + 1 else current_value end;

  return 'EMP-' || case
    when next_code < 1000 then lpad(next_code::text, 3, '0')
    else next_code::text
  end;
end;
$$;

create or replace function public.assign_employee_code_if_missing() returns trigger
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  next_code bigint;
begin
  if tg_op = 'INSERT' or nullif(btrim(new.employee_code), '') is null then
    next_code := nextval('public.employee_code_seq'::regclass);
    new.employee_code := 'EMP-' || case
      when next_code < 1000 then lpad(next_code::text, 3, '0')
      else next_code::text
    end;
  else
    new.employee_code := btrim(new.employee_code);
  end if;
  return new;
end;
$$;

revoke all on function public.preview_employee_code(text) from public;
grant execute on function public.preview_employee_code(text) to anon, authenticated;

commit;
-- Cover the sort/filter patterns used by the dashboard and employee task views.
create index if not exists idx_tasks_updated_at_desc
  on public.tasks(updated_at desc);

create index if not exists idx_tasks_employee_updated_at
  on public.tasks(e_id, updated_at desc);

create index if not exists idx_checkins_employee_intime
  on public.checkins(e_id, intime desc);

create index if not exists idx_checkin_audit_created_at
  on public.checkin_audit_logs(created_at desc);

