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
