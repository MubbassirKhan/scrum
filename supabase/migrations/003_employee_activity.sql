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
        info := concat_ws(' · ',new.task_name,new.status,new.priority);
      else
        if (to_jsonb(old)-'updated_at')=(to_jsonb(new)-'updated_at') then return null; end if;
        label := 'Task updated';
        info := concat_ws(' · ',new.task_name,
          case when old.status<>new.status then old.status || ' → ' || new.status end,
          case when old.priority<>new.priority then 'Priority: ' || old.priority || ' → ' || new.priority end,
          case when old.task_name<>new.task_name then 'Renamed from ' || old.task_name end,
          case when old.description is distinct from new.description then 'Description changed' end,
          case when old.start_date is distinct from new.start_date then 'Start: ' || coalesce(new.start_date::text,'cleared') end,
          case when old.due_date is distinct from new.due_date then 'Due: ' || coalesce(new.due_date::text,'cleared') end,
          case when old.e_id<>new.e_id then 'Assignment changed' end);
        if old.e_id<>new.e_id then
          insert into scrum_private.activity(employee_id,employee_name,event,detail)
            select old.e_id,e.name,label,old.task_name || ' · Reassigned away' from public.employees e where e.id=old.e_id;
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
      label := 'Attendance updated'; info := concat_ws(' — ',new.intime::text,coalesce(new.outtime::text,'Open'));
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
