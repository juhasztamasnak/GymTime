-- Sprint 3 follow-up: allow every current group member to manage workouts.
-- Run after sprint3.sql in the existing Supabase project.
begin;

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

revoke execute on function public.gym_set_workout(uuid,date,integer,boolean) from public, anon, authenticated;
grant execute on function public.gym_set_workout(uuid,date,integer,boolean) to authenticated;
commit;
