-- Sprint 3.1: allow half-hour evening slots, preserving all existing data.
-- Run after sprint3.sql (and sprint3-member-workouts.sql if already installed).
begin;

-- Keep the existing keys, foreign keys, RLS and realtime triggers.
alter table public.gym_availability drop constraint if exists gym_availability_hour_check;
alter table public.gym_workouts drop constraint if exists gym_workouts_hour_check;
alter table public.gym_availability alter column hour type numeric using hour::numeric;
alter table public.gym_workouts alter column hour type numeric using hour::numeric;
alter table public.gym_availability add constraint gym_availability_hour_check
  check (hour in (6,7,8,9,10,11,12,13,14,15,16,17,17.5,18,18.5,19,19.5,20,20.5,21));
alter table public.gym_workouts add constraint gym_workouts_hour_check
  check (hour in (6,7,8,9,10,11,12,13,14,15,16,17,17.5,18,18.5,19,19.5,20,20.5,21));

-- Drop the integer overload so PostgREST resolves the single numeric RPC.
drop function if exists public.gym_set_availability(uuid,date,integer,boolean);
drop function if exists public.gym_set_workout(uuid,date,integer,boolean);

create or replace function public.gym_set_availability(p_group uuid,p_day date,p_hour numeric,p_available boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_day is null or p_hour is null or p_hour not in (6,7,8,9,10,11,12,13,14,15,16,17,17.5,18,18.5,19,19.5,20,20.5,21) or p_available is null then raise exception 'INVALID_SLOT'; end if;
  perform 1 from public.gym_members where user_id=uid and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  if (p_day+(p_hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest' <= now() then raise exception 'PAST_SLOT'; end if;
  if p_available then
    insert into public.gym_availability(group_id,user_id,day,hour) values(p_group,uid,p_day,p_hour) on conflict do nothing;
  else
    delete from public.gym_availability where group_id=p_group and user_id=uid and day=p_day and hour=p_hour;
  end if;
end $$;

create or replace function public.gym_set_workout(p_group uuid,p_day date,p_hour numeric,p_confirmed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_day is null or p_hour is null or p_hour not in (6,7,8,9,10,11,12,13,14,15,16,17,17.5,18,18.5,19,19.5,20,20.5,21) or p_confirmed is null then raise exception 'INVALID_SLOT'; end if;
  perform 1 from public.gym_members where user_id=uid and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  if (p_day+(p_hour*60)::integer*interval '1 minute') at time zone 'Europe/Budapest' <= now() then raise exception 'PAST_SLOT'; end if;
  if p_confirmed then
    insert into public.gym_workouts(group_id,day,hour) values(p_group,p_day,p_hour) on conflict do nothing;
  else
    delete from public.gym_workouts where group_id=p_group and day=p_day and hour=p_hour;
  end if;
end $$;

revoke execute on function public.gym_set_availability(uuid,date,numeric,boolean),
  public.gym_set_workout(uuid,date,numeric,boolean) from public, anon, authenticated;
grant execute on function public.gym_set_availability(uuid,date,numeric,boolean),
  public.gym_set_workout(uuid,date,numeric,boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
