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