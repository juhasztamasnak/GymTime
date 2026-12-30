-- G07. After sprint7.sql. Keep existing opt-ins. New subscriptions are reminder-only.
begin;
alter table public.gym_push_devices
  alter column confirmed set default false,
  alter column cancelled set default false,
  alter column weekly set default false,
  add column if not exists quiet_start integer,
  add column if not exists quiet_end integer;
alter table public.gym_push_devices drop constraint if exists gym_quiet_range;
alter table public.gym_push_devices add constraint gym_quiet_range check(
 (quiet_start is null and quiet_end is null) or
 (quiet_start is not null and quiet_end is not null and quiet_start between 0 and 1439
 and quiet_end between 0 and 1439 and quiet_start<>quiet_end));

create or replace function public.gym_is_quiet(first_min int,last_min int,instant timestamptz)
returns boolean language sql stable set search_path='' as $$
 select coalesce(case when first_min<last_min then m>=first_min and m<last_min
 else m>=first_min or m<last_min end,false)
 from (select extract(hour from t)*60+extract(minute from t) m
 from (select instant at time zone 'Europe/Budapest' t) x) y;
$$;

create or replace function public.gym_push_settings(p_endpoint text,p_confirmed boolean,p_cancelled boolean,
 p_reminder integer,p_weekly boolean,p_start integer,p_end integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.gym_push_preferences(p_endpoint,p_confirmed,p_cancelled,p_reminder,p_weekly);
 update public.gym_push_devices set quiet_start=p_start,quiet_end=p_end
 where endpoint=p_endpoint and user_id=auth.uid();
end $$;
revoke all on function public.gym_push_settings(text,boolean,boolean,integer,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.gym_push_settings(text,boolean,boolean,integer,boolean,integer,integer) to authenticated;

-- Confirm the lease, subscription, attendance and current reminder window immediately before sending.
create or replace function public.gym_push_ready(p_id uuid,p_lease uuid,p_endpoint text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.gym_push_jobs j join public.gym_push_devices d on d.id=j.device_id
 where j.id=p_id and j.lease=p_lease and d.endpoint=p_endpoint and j.lease_until>now()
 and j.finished_at is null and j.expires_at>now() and not public.gym_is_quiet(d.quiet_start,d.quiet_end,now())
 and (j.kind='test' or exists(select from public.gym_members where group_id=j.group_id and user_id=d.user_id))
 and case j.kind
 when 'reminder' then d.reminder_minutes>0 and exists(
   select from public.gym_workouts w join public.gym_attendance a using(group_id,day,hour)
   where w.notification_id=j.workout_id and a.user_id=d.user_id and a.attending
   and ((w.day+(w.hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest')
       -make_interval(mins=>d.reminder_minutes) between now()-interval '10 minutes' and now())
 when 'weekly' then d.weekly
 when 'cancelled' then d.cancelled and not exists(select from public.gym_workouts where group_id=j.group_id and day=j.workout_day and hour=j.workout_hour)
 when 'confirmed' then d.confirmed and exists(select from public.gym_workouts where notification_id=j.workout_id)
 when 'attendance' then d.cancelled and exists(select from public.gym_workouts where notification_id=j.workout_id)
 else j.kind='test' end);
$$;
revoke all on function public.gym_push_ready(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.gym_push_ready(uuid,uuid,text) to service_role;

create or replace function public.gym_push_state(p_endpoint text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); d public.gym_push_devices;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into d from public.gym_push_devices where user_id=uid and endpoint=p_endpoint;
  return jsonb_build_object('public_key',(select public_key from public.gym_push_config where singleton),
    'member',exists(select 1 from public.gym_members where user_id=uid),
    'quiet_start',d.quiet_start,'quiet_end',d.quiet_end,'enabled',d.id is not null,'confirmed',coalesce(d.confirmed,false),'cancelled',coalesce(d.cancelled,false),
    'reminder_minutes',coalesce(d.reminder_minutes,60),'weekly',coalesce(d.weekly,false));
end $$;
create or replace function public.gym_push_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Europe/Budapest'; result jsonb;
begin
  delete from public.gym_push_jobs where created_at<now()-interval '7 days';
  -- Consume quiet events rather than delivering a burst at the end of the interval.
  insert into public.gym_push_jobs(device_id,group_id,kind,event_key,workout_id,workout_day,workout_hour,expires_at)
    select d.id,w.group_id,'reminder',w.notification_id::text,w.notification_id,w.day,w.hour,least(t.starts,now()+interval '10 minutes')
    from public.gym_workouts w join public.gym_members m on m.group_id=w.group_id
    join public.gym_push_devices d on d.user_id=m.user_id
    join public.gym_attendance a on a.group_id=w.group_id and a.user_id=m.user_id and a.day=w.day and a.hour=w.hour and a.attending
    cross join lateral (select (w.day+(w.hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest' as starts) t
    where w.day between local_now::date and local_now::date+1 and d.reminder_minutes>0 and t.starts>now()
      and t.starts-make_interval(mins=>d.reminder_minutes) between now()-interval '10 minutes' and now()
    and not public.gym_is_quiet(d.quiet_start,d.quiet_end,t.starts-make_interval(mins=>d.reminder_minutes))
    on conflict do nothing;
  if extract(isodow from local_now)=7 and local_now::time between time '18:00' and time '18:15' then
    insert into public.gym_push_jobs(device_id,group_id,kind,event_key,expires_at)
      select d.id,m.group_id,'weekly',local_now::date::text,now()+interval '15 minutes'
      from public.gym_push_devices d join public.gym_members m on m.user_id=d.user_id where d.weekly
      on conflict do nothing;
  end if;
  update public.gym_push_jobs j set finished_at=now(),lease=null,lease_until=null
  from public.gym_push_devices d where j.device_id=d.id and j.finished_at is null
    and j.due_at<=now() and j.expires_at>now() and
    (public.gym_is_quiet(d.quiet_start,d.quiet_end,now()) or
     public.gym_is_quiet(d.quiet_start,d.quiet_end,j.created_at));
  with candidates as (
    select j.id from public.gym_push_jobs j join public.gym_push_devices d on d.id=j.device_id
    where j.finished_at is null and j.due_at<=now() and j.expires_at>now() and j.attempts<3 and (j.lease_until is null or j.lease_until<now())
      and (j.kind='test' or exists(select 1 from public.gym_members m where m.user_id=d.user_id and m.group_id=j.group_id))
      and case j.kind
        when 'confirmed' then d.confirmed and exists(select 1 from public.gym_workouts w where w.notification_id=j.workout_id)
        when 'cancelled' then d.cancelled and not exists(select 1 from public.gym_workouts w where w.group_id=j.group_id and w.day=j.workout_day and w.hour=j.workout_hour)
        when 'reminder' then d.reminder_minutes>0 and exists(select 1 from public.gym_workouts w join public.gym_attendance a on a.group_id=w.group_id and a.day=w.day and a.hour=w.hour where w.notification_id=j.workout_id and a.user_id=d.user_id and a.attending)
        when 'attendance' then d.cancelled and exists(select 1 from public.gym_workouts w where w.notification_id=j.workout_id)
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
notify pgrst,'reload schema';
commit;
