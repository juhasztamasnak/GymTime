-- Sprint 5: run AFTER sprint3-half-hour.sql. Existing data stays intact.
begin;
alter table public.gym_workouts add column if not exists notification_id uuid not null default gen_random_uuid();
create unique index if not exists gym_workouts_notification_idx on public.gym_workouts(notification_id);
create table if not exists public.gym_push_config (
  singleton boolean primary key default true check(singleton),
  public_key text not null check(public_key ~ '^[A-Za-z0-9_-]{87}$')
);
create table if not exists public.gym_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  confirmed boolean not null default true,
  cancelled boolean not null default true,
  reminder_minutes integer not null default 60 check(reminder_minutes in (0,30,60,120)),
  weekly boolean not null default true
);
create index if not exists gym_push_devices_user_idx on public.gym_push_devices(user_id);
create table if not exists public.gym_push_jobs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.gym_push_devices(id) on delete cascade,
  group_id uuid references public.gym_groups(id) on delete cascade,
  kind text not null check(kind in ('confirmed','cancelled','reminder','weekly','test')),
  event_key text not null,
  workout_id uuid,
  workout_day date,
  workout_hour numeric,
  due_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  attempts integer not null default 0,
  lease uuid,
  lease_until timestamptz,
  finished_at timestamptz,
  unique(device_id,kind,event_key)
);
create index if not exists gym_push_jobs_due_idx on public.gym_push_jobs(due_at) where finished_at is null;
alter table public.gym_push_config enable row level security;
alter table public.gym_push_devices enable row level security;
alter table public.gym_push_jobs enable row level security;
revoke all on public.gym_push_config,public.gym_push_devices,public.gym_push_jobs from public,anon,authenticated;

create or replace function public.gym_push_state(p_endpoint text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); d public.gym_push_devices;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into d from public.gym_push_devices where user_id=uid and endpoint=p_endpoint;
  return jsonb_build_object('public_key',(select public_key from public.gym_push_config where singleton),
    'member',exists(select 1 from public.gym_members where user_id=uid),
    'enabled',d.id is not null,'confirmed',coalesce(d.confirmed,true),'cancelled',coalesce(d.cancelled,true),
    'reminder_minutes',coalesce(d.reminder_minutes,60),'weekly',coalesce(d.weekly,true));
end $$;

create or replace function public.gym_push_register(p_endpoint text,p_p256dh text,p_auth text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists(select 1 from public.gym_members where user_id=uid) then raise exception 'GROUP_REQUIRED'; end if;
  if not exists(select 1 from public.gym_push_config where singleton) then raise exception 'PUSH_NOT_CONFIGURED'; end if;
  -- Only known browser push services, no arbitrary server-side HTTP targets.
  if p_endpoint is null or length(p_endpoint)>2048 or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?web\.push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)/[^[:space:]#]+$'
    or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'INVALID_SUBSCRIPTION'; end if;
  -- Never transfer an existing endpoint to another account.
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  if not exists(select 1 from public.gym_push_devices where user_id=uid and endpoint=p_endpoint)
    and (select count(*) from public.gym_push_devices where user_id=uid)>=10 then raise exception 'DEVICE_LIMIT'; end if;
  insert into public.gym_push_devices(user_id,endpoint,p256dh,auth_key) values(uid,p_endpoint,p_p256dh,p_auth)
    on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key where gym_push_devices.user_id=uid;
  if not found then raise exception 'ENDPOINT_IN_USE'; end if;
end $$;
create or replace function public.gym_push_remove(p_endpoint text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  delete from public.gym_push_devices where user_id=auth.uid() and endpoint=p_endpoint;
end $$;
create or replace function public.gym_push_preferences(p_endpoint text,p_confirmed boolean,p_cancelled boolean,p_reminder integer,p_weekly boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_confirmed is null or p_cancelled is null or p_reminder is null or p_reminder not in (0,30,60,120) or p_weekly is null then raise exception 'INVALID_PREFERENCES'; end if;
  update public.gym_push_devices set confirmed=p_confirmed,cancelled=p_cancelled,reminder_minutes=p_reminder,weekly=p_weekly where user_id=auth.uid() and endpoint=p_endpoint;
  if not found then raise exception 'DEVICE_REQUIRED'; end if;
end $$;
create or replace function public.gym_push_test(p_endpoint text)
returns void language plpgsql security definer set search_path='' as $$
declare did uuid;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select id into did from public.gym_push_devices where user_id=auth.uid() and endpoint=p_endpoint for update;
  if did is null then raise exception 'DEVICE_REQUIRED'; end if;
  if exists(select 1 from public.gym_push_jobs where device_id=did and kind='test' and created_at>now()-interval '1 minute') then raise exception 'TEST_RATE_LIMIT'; end if;
  insert into public.gym_push_jobs(device_id,kind,event_key,expires_at) values(did,'test',gen_random_uuid()::text,now()+interval '5 minutes');
end $$;

-- Enqueue only actual workout changes, not repeated RPC requests or availability votes.
create or replace function public.gym_push_workout_event()
returns trigger language plpgsql security definer set search_path='' as $$
declare w public.gym_workouts; k text; starts timestamptz;
begin
  if tg_op='INSERT' then w:=new; k:='confirmed'; else w:=old; k:='cancelled'; end if;
  starts:=(w.day+(w.hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest';
  if starts<=now() or not exists(select 1 from public.gym_groups where id=w.group_id) then return null; end if;
  insert into public.gym_push_jobs(device_id,group_id,kind,event_key,workout_id,workout_day,workout_hour,expires_at)
    select d.id,w.group_id,k,w.notification_id::text,w.notification_id,w.day,w.hour,least(starts,now()+interval '1 hour')
    from public.gym_push_devices d join public.gym_members m on m.user_id=d.user_id
    where m.group_id=w.group_id and case when k='confirmed' then d.confirmed else d.cancelled end
    on conflict do nothing;
  return null;
end $$;
drop trigger if exists gym_push_workout_event on public.gym_workouts;
create trigger gym_push_workout_event after insert or delete on public.gym_workouts for each row execute function public.gym_push_workout_event();

-- Worker-only RPC: enqueue due reminders and claim a small batch atomically.
create or replace function public.gym_push_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Europe/Budapest'; result jsonb;
begin
  delete from public.gym_push_jobs where created_at<now()-interval '7 days';
  insert into public.gym_push_jobs(device_id,group_id,kind,event_key,workout_id,workout_day,workout_hour,expires_at)
    select d.id,w.group_id,'reminder',w.notification_id::text,w.notification_id,w.day,w.hour,least(t.starts,now()+interval '10 minutes')
    from public.gym_workouts w join public.gym_members m on m.group_id=w.group_id
    join public.gym_push_devices d on d.user_id=m.user_id
    join public.gym_availability a on a.group_id=w.group_id and a.user_id=m.user_id and a.day=w.day and a.hour=w.hour
    cross join lateral (select (w.day+(w.hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest' as starts) t
    where w.day between local_now::date and local_now::date+1 and d.reminder_minutes>0 and t.starts>now()
      and t.starts-make_interval(mins=>d.reminder_minutes) between now()-interval '10 minutes' and now()
    on conflict do nothing;
  if extract(isodow from local_now)=7 and local_now::time between time '18:00' and time '18:15' then
    insert into public.gym_push_jobs(device_id,group_id,kind,event_key,expires_at)
      select d.id,m.group_id,'weekly',local_now::date::text,now()+interval '15 minutes'
      from public.gym_push_devices d join public.gym_members m on m.user_id=d.user_id where d.weekly
      on conflict do nothing;
  end if;
  with candidates as (
    select j.id from public.gym_push_jobs j join public.gym_push_devices d on d.id=j.device_id
    where j.finished_at is null and j.due_at<=now() and j.expires_at>now() and j.attempts<3 and (j.lease_until is null or j.lease_until<now())
      and (j.kind='test' or exists(select 1 from public.gym_members m where m.user_id=d.user_id and m.group_id=j.group_id))
      and case j.kind
        when 'confirmed' then d.confirmed and exists(select 1 from public.gym_workouts w where w.notification_id=j.workout_id)
        when 'cancelled' then d.cancelled and not exists(select 1 from public.gym_workouts w where w.group_id=j.group_id and w.day=j.workout_day and w.hour=j.workout_hour)
        when 'reminder' then d.reminder_minutes>0 and exists(select 1 from public.gym_workouts w join public.gym_availability a on a.group_id=w.group_id and a.day=w.day and a.hour=w.hour where w.notification_id=j.workout_id and a.user_id=d.user_id)
        when 'weekly' then d.weekly else true end
    order by j.due_at,j.id limit 20 for update of j skip locked
  ), claimed as (
    update public.gym_push_jobs j set attempts=attempts+1,lease=gen_random_uuid(),lease_until=now()+interval '3 minutes'
    from candidates c where j.id=c.id returning j.*
  ) select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'lease',j.lease,'kind',j.kind,'day',j.workout_day,'hour',j.workout_hour,
    'expires_at',j.expires_at,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth_key)), '[]'::jsonb) into result
    from claimed j join public.gym_push_devices d on d.id=j.device_id;
  return result;
end $$;
create or replace function public.gym_push_finish(p_id uuid,p_lease uuid,p_result text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_result='gone' then
    delete from public.gym_push_devices d where d.id=(select device_id from public.gym_push_jobs where id=p_id and lease=p_lease);
  elsif p_result='retry' then
    update public.gym_push_jobs set lease=null,lease_until=null,due_at=now()+interval '1 minute' where id=p_id and lease=p_lease;
  else
    update public.gym_push_jobs set finished_at=now(),lease=null,lease_until=null where id=p_id and lease=p_lease;
  end if;
end $$;
revoke execute on function public.gym_push_state(text),public.gym_push_register(text,text,text),public.gym_push_remove(text),public.gym_push_preferences(text,boolean,boolean,integer,boolean),public.gym_push_test(text),public.gym_push_workout_event(),public.gym_push_claim(),public.gym_push_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.gym_push_state(text),public.gym_push_register(text,text,text),public.gym_push_remove(text),public.gym_push_preferences(text,boolean,boolean,integer,boolean),public.gym_push_test(text) to authenticated;
grant execute on function public.gym_push_claim(),public.gym_push_finish(uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
