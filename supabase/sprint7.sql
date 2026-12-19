-- GymTime 0.7.0: run after Sprint 6. Existing workouts and availability are preserved.
begin;
create table if not exists public.gym_attendance (
  group_id uuid not null, day date not null, hour numeric not null, user_id uuid not null,
  attending boolean not null,
  primary key (group_id,day,hour,user_id),
  foreign key (group_id,day,hour) references public.gym_workouts(group_id,day,hour) on delete cascade,
  foreign key (user_id,group_id) references public.gym_members(user_id,group_id) on delete cascade
);
create table if not exists public.gym_weekly_goals (
  user_id uuid not null, group_id uuid not null, goal integer not null check(goal between 1 and 14),
  primary key(user_id,group_id),
  foreign key(user_id,group_id) references public.gym_members(user_id,group_id) on delete cascade
);
create table if not exists public.gym_cancelled_workouts (
  group_id uuid not null references public.gym_groups(id) on delete cascade,
  day date not null, hour numeric not null, primary key(group_id,day,hour)
);
alter table public.gym_attendance enable row level security;
alter table public.gym_weekly_goals enable row level security;
alter table public.gym_cancelled_workouts enable row level security;
revoke all on public.gym_attendance,public.gym_weekly_goals,public.gym_cancelled_workouts from public,anon,authenticated;

-- Backfill only once; never rewrite a later explicit response on rerun.
alter table public.gym_workouts add column if not exists attendance_seeded boolean not null default false;
insert into public.gym_attendance(group_id,day,hour,user_id,attending)
  select w.group_id,w.day,w.hour,a.user_id,true from public.gym_workouts w
  join public.gym_availability a using(group_id,day,hour) where not w.attendance_seeded
  on conflict do nothing;
update public.gym_workouts set attendance_seeded=true where not attendance_seeded;
alter table public.gym_workouts alter column attendance_seeded set default true;

create or replace function public.gym_attendance_seed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    delete from public.gym_cancelled_workouts where group_id=new.group_id and day=new.day and hour=new.hour;
    insert into public.gym_attendance(group_id,day,hour,user_id,attending)
      select new.group_id,new.day,new.hour,a.user_id,true from public.gym_availability a
      where a.group_id=new.group_id and a.day=new.day and a.hour=new.hour on conflict do nothing;
  elsif exists(select 1 from public.gym_groups where id=old.group_id) then
    insert into public.gym_cancelled_workouts(group_id,day,hour) values(old.group_id,old.day,old.hour) on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists gym_attendance_seed on public.gym_workouts;
create trigger gym_attendance_seed after insert or delete on public.gym_workouts for each row execute function public.gym_attendance_seed();
drop trigger if exists gym_schedule_notify on public.gym_attendance;
create trigger gym_schedule_notify after insert or update or delete on public.gym_attendance for each row execute function public.gym_schedule_notify();
drop trigger if exists gym_schedule_notify on public.gym_weekly_goals;
create trigger gym_schedule_notify after insert or update or delete on public.gym_weekly_goals for each row execute function public.gym_schedule_notify();

-- Participation updates are independent from availability. Past corrections do not send push.
alter table public.gym_push_jobs drop constraint if exists gym_push_jobs_kind_check;
alter table public.gym_push_jobs add constraint gym_push_jobs_kind_check check(kind in ('confirmed','cancelled','reminder','weekly','test','attendance'));
create or replace function public.gym_set_attendance(p_group uuid,p_day date,p_hour numeric,p_attending boolean)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); w public.gym_workouts; previous boolean; starts timestamptz;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_attending is null then raise exception 'INVALID_SLOT'; end if;
  perform 1 from public.gym_members where user_id=uid and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  select * into w from public.gym_workouts where group_id=p_group and day=p_day and hour=p_hour for update;
  if not found then raise exception 'WORKOUT_REQUIRED'; end if;
  select attending into previous from public.gym_attendance where group_id=p_group and day=p_day and hour=p_hour and user_id=uid;
  if previous is not distinct from p_attending then return; end if;
  insert into public.gym_attendance(group_id,day,hour,user_id,attending) values(p_group,p_day,p_hour,uid,p_attending)
    on conflict(group_id,day,hour,user_id) do update set attending=excluded.attending;
  starts:=(p_day+(p_hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest';
  if starts>now() then
    -- The existing cancellation preference also controls participation changes.
    insert into public.gym_push_jobs(device_id,group_id,kind,event_key,workout_id,workout_day,workout_hour,expires_at)
      select d.id,p_group,'attendance',gen_random_uuid()::text,w.notification_id,p_day,p_hour,least(starts,now()+interval '10 minutes')
      from public.gym_push_devices d join public.gym_members m on m.user_id=d.user_id
      where m.group_id=p_group and m.user_id<>uid and d.cancelled;
  end if;
end $$;
create or replace function public.gym_set_weekly_goal(p_group uuid,p_goal integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_goal is null or p_goal not between 1 and 14 then raise exception 'INVALID_GOAL'; end if;
  perform 1 from public.gym_members where user_id=auth.uid() and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  insert into public.gym_weekly_goals(user_id,group_id,goal) values(auth.uid(),p_group,p_goal)
    on conflict(user_id,group_id) do update set goal=excluded.goal;
end $$;

-- Dedicated history query: current week plus previous 52 weeks, current group only.
create or replace function public.gym_history()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); gid uuid; local_now timestamp:=now() at time zone 'Europe/Budapest';
  first_day date:=date_trunc('week',local_now)::date-364;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select group_id into gid from public.gym_members where user_id=uid;
  if gid is null then return null; end if;
  return jsonb_build_object('group_id',gid,'self_id',uid,'today',local_now::date,
    'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name,'goal',coalesce(g.goal,3)) order by m.joined_at),'[]')
      from public.gym_members m join public.gym_profiles p on p.user_id=m.user_id left join public.gym_weekly_goals g on g.user_id=m.user_id and g.group_id=m.group_id where m.group_id=gid),
    'workouts',(select coalesce(jsonb_agg(jsonb_build_object('day',w.day,'hour',w.hour,'cancelled',w.cancelled) order by w.day desc,w.hour desc),'[]') from (
      select day,hour,false as cancelled from public.gym_workouts where group_id=gid and day>=first_day and day+(hour*60)::integer*interval '1 minute'<=local_now
      union all select day,hour,true from public.gym_cancelled_workouts where group_id=gid and day>=first_day and day+(hour*60)::integer*interval '1 minute'<=local_now) w),
    'attendance',(select coalesce(jsonb_agg(jsonb_build_object('day',a.day,'hour',a.hour,'user_id',a.user_id,'attending',a.attending)),'[]') from public.gym_attendance a where a.group_id=gid and a.day>=first_day and a.day<=local_now::date),
    'training_preferences',(select coalesce(jsonb_agg(jsonb_build_object('day',t.day,'user_id',t.user_id,'type',t.training_type)),'[]') from public.gym_training_preferences t where t.group_id=gid and t.day>=first_day and t.day<=local_now::date));
end $$;
revoke execute on function public.gym_attendance_seed(),public.gym_set_attendance(uuid,date,numeric,boolean),public.gym_set_weekly_goal(uuid,integer),public.gym_history() from public,anon,authenticated;
grant execute on function public.gym_set_attendance(uuid,date,numeric,boolean),public.gym_set_weekly_goal(uuid,integer),public.gym_history() to authenticated;

create or replace function public.gym_schedule(p_week date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); grp public.gym_groups;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_week is null or extract(isodow from p_week)<>1 then raise exception 'INVALID_WEEK'; end if;
  select g.* into grp from public.gym_groups g join public.gym_members m on m.group_id=g.id
    where m.user_id=uid;
  if grp.id is null then return null; end if;
  return jsonb_build_object(
    'group_id',grp.id,'group_name',grp.name,'self_id',uid,'is_owner',grp.owner_id=uid,
    'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name)
      order by m.joined_at,m.user_id),'[]'::jsonb) from public.gym_members m
      join public.gym_profiles p on p.user_id=m.user_id where m.group_id=grp.id),
    'availability',(select coalesce(jsonb_agg(jsonb_build_object('day',a.day,'hour',a.hour,'user_id',a.user_id)),
      '[]'::jsonb) from public.gym_availability a where a.group_id=grp.id and a.day>=p_week and a.day<p_week+7),
    'training_preferences',(select coalesce(jsonb_agg(jsonb_build_object('day',t.day,'user_id',t.user_id,'type',t.training_type)), '[]'::jsonb) from public.gym_training_preferences t where t.group_id=grp.id and t.day>=p_week and t.day<p_week+7),
    'attendance',(select coalesce(jsonb_agg(jsonb_build_object('day',a.day,'hour',a.hour,'user_id',a.user_id,'attending',a.attending)),'[]'::jsonb) from public.gym_attendance a where a.group_id=grp.id and a.day>=p_week and a.day<p_week+7),
    'workouts',(select coalesce(jsonb_agg(jsonb_build_object('day',w.day,'hour',w.hour) order by w.day,w.hour),
      '[]'::jsonb) from public.gym_workouts w where w.group_id=grp.id and w.day>=p_week and w.day<p_week+7)
  );
end $$;
create or replace function public.gym_push_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Europe/Budapest'; result jsonb;
begin
  delete from public.gym_push_jobs where created_at<now()-interval '7 days';
  insert into public.gym_push_jobs(device_id,group_id,kind,event_key,workout_id,workout_day,workout_hour,expires_at)
    select d.id,w.group_id,'reminder',w.notification_id::text,w.notification_id,w.day,w.hour,least(t.starts,now()+interval '10 minutes')
    from public.gym_workouts w join public.gym_members m on m.group_id=w.group_id
    join public.gym_push_devices d on d.user_id=m.user_id
    join public.gym_attendance a on a.group_id=w.group_id and a.user_id=m.user_id and a.day=w.day and a.hour=w.hour and a.attending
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
revoke execute on function public.gym_schedule(date),public.gym_push_claim() from public,anon,authenticated;
grant execute on function public.gym_schedule(date) to authenticated;
grant execute on function public.gym_push_claim() to service_role;
notify pgrst,'reload schema';
commit;
