-- GymTime Sprint 3. Run AFTER sprint2.sql, in the same project.
begin;

-- A member leaving a team automatically loses their availability in that team.
create unique index if not exists gym_members_user_group_uq on public.gym_members(user_id, group_id);
create table if not exists public.gym_availability (
  group_id uuid not null,
  user_id uuid not null,
  day date not null,
  hour integer not null check (hour between 6 and 21),
  primary key (group_id, day, hour, user_id),
  foreign key (user_id, group_id) references public.gym_members(user_id, group_id) on delete cascade
);
create index if not exists gym_availability_member_idx on public.gym_availability(user_id, group_id);
create table if not exists public.gym_workouts (
  group_id uuid not null references public.gym_groups(id) on delete cascade,
  day date not null,
  hour integer not null check (hour between 6 and 21),
  primary key (group_id, day, hour)
);
-- Realtime publishes only an opaque group revision, not member data.
create table if not exists public.gym_schedule_changes (
  group_id uuid primary key references public.gym_groups(id) on delete cascade,
  revision bigint not null default 0
);
alter table public.gym_availability enable row level security;
alter table public.gym_workouts enable row level security;
alter table public.gym_schedule_changes enable row level security;
revoke all on public.gym_availability, public.gym_workouts, public.gym_schedule_changes from public, anon, authenticated;

create or replace function public.gym_can_read_schedule(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.gym_members where user_id=auth.uid() and group_id=p_group);
$$;
revoke execute on function public.gym_can_read_schedule(uuid) from public, anon, authenticated;
grant execute on function public.gym_can_read_schedule(uuid) to authenticated;
drop policy if exists gym_change_read on public.gym_schedule_changes;
create policy gym_change_read on public.gym_schedule_changes for select to authenticated
  using (public.gym_can_read_schedule(group_id));
grant select on public.gym_schedule_changes to authenticated;

insert into public.gym_schedule_changes(group_id) select id from public.gym_groups on conflict do nothing;
create or replace function public.gym_schedule_init()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.gym_schedule_changes(group_id) values(new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists gym_schedule_init on public.gym_groups;
create trigger gym_schedule_init after insert on public.gym_groups
  for each row execute function public.gym_schedule_init();

create or replace function public.gym_schedule_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if tg_op='DELETE' then gid:=old.group_id; else gid:=new.group_id; end if;
  update public.gym_schedule_changes set revision=revision+1 where group_id=gid;
  return null;
end $$;
drop trigger if exists gym_schedule_notify on public.gym_availability;
create trigger gym_schedule_notify after insert or delete on public.gym_availability
  for each row execute function public.gym_schedule_notify();
drop trigger if exists gym_schedule_notify on public.gym_workouts;
create trigger gym_schedule_notify after insert or delete on public.gym_workouts
  for each row execute function public.gym_schedule_notify();
drop trigger if exists gym_schedule_notify on public.gym_members;
create trigger gym_schedule_notify after insert or delete on public.gym_members
  for each row execute function public.gym_schedule_notify();

create or replace function public.gym_schedule_profile_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.gym_schedule_changes c set revision=revision+1
    where c.group_id=(select m.group_id from public.gym_members m where m.user_id=new.user_id);
  return null;
end $$;
drop trigger if exists gym_schedule_profile_notify on public.gym_profiles;
create trigger gym_schedule_profile_notify after update of display_name on public.gym_profiles
  for each row when (old.display_name is distinct from new.display_name)
  execute function public.gym_schedule_profile_notify();
revoke execute on function public.gym_schedule_init(), public.gym_schedule_notify(),
  public.gym_schedule_profile_notify() from public, anon, authenticated;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename='gym_schedule_changes') then
    alter publication supabase_realtime add table public.gym_schedule_changes;
  end if;
end $$;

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
    'workouts',(select coalesce(jsonb_agg(jsonb_build_object('day',w.day,'hour',w.hour) order by w.day,w.hour),
      '[]'::jsonb) from public.gym_workouts w where w.group_id=grp.id and w.day>=p_week and w.day<p_week+7)
  );
end $$;

create or replace function public.gym_set_availability(p_group uuid,p_day date,p_hour integer,p_available boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_day is null or p_hour is null or p_hour not between 6 and 21 or p_available is null then raise exception 'INVALID_SLOT'; end if;
  perform 1 from public.gym_members where user_id=uid and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  if (p_day+p_hour*interval '1 hour') at time zone 'Europe/Budapest' <= now() then raise exception 'PAST_SLOT'; end if;
  if p_available then
    insert into public.gym_availability(group_id,user_id,day,hour) values(p_group,uid,p_day,p_hour) on conflict do nothing;
  else
    delete from public.gym_availability where group_id=p_group and user_id=uid and day=p_day and hour=p_hour;
  end if;
end $$;

create or replace function public.gym_set_workout(p_group uuid,p_day date,p_hour integer,p_confirmed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_day is null or p_hour is null or p_hour not between 6 and 21 or p_confirmed is null then raise exception 'INVALID_SLOT'; end if;
  perform 1 from public.gym_members where user_id=uid and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  if (p_day+p_hour*interval '1 hour') at time zone 'Europe/Budapest' <= now() then raise exception 'PAST_SLOT'; end if;
  if p_confirmed then
    insert into public.gym_workouts(group_id,day,hour) values(p_group,p_day,p_hour) on conflict do nothing;
  else
    delete from public.gym_workouts where group_id=p_group and day=p_day and hour=p_hour;
  end if;
end $$;

revoke execute on function public.gym_schedule(date), public.gym_set_availability(uuid,date,integer,boolean),
  public.gym_set_workout(uuid,date,integer,boolean) from public, anon, authenticated;
grant execute on function public.gym_schedule(date), public.gym_set_availability(uuid,date,integer,boolean),
  public.gym_set_workout(uuid,date,integer,boolean) to authenticated;
commit;
