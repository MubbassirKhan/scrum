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