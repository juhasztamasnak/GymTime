-- G02. Run after sprint7.sql in the test project. The original RPC remains available.
begin;
create or replace function public.gym_overview(p_week date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  data jsonb:=public.gym_schedule(p_week);
  gid uuid:=(data->>'group_id')::uuid;
  uid uuid:=auth.uid();
  local_now timestamp:=now() at time zone 'Europe/Budapest';
  monday date:=date_trunc('week',local_now)::date;
begin
  if gid is null then return null; end if;
  return data || jsonb_build_object(
    'weekly_goal',coalesce((select goal from public.gym_weekly_goals where group_id=gid and user_id=uid),3),
    'weekly_done',(select count(*) from public.gym_workouts w join public.gym_attendance a using(group_id,day,hour)
      where w.group_id=gid and a.user_id=uid and a.attending and w.day>=monday
      and w.day+(w.hour*60)::integer*interval '1 minute'<=local_now),
    'upcoming',(select jsonb_build_object('day',w.day,'hour',w.hour,
      'attendance',(select coalesce(jsonb_agg(jsonb_build_object('day',a.day,'hour',a.hour,'user_id',a.user_id,'attending',a.attending) order by a.user_id),'[]')
        from public.gym_attendance a where a.group_id=gid and a.day=w.day and a.hour=w.hour),
      'training_preferences',(select coalesce(jsonb_agg(jsonb_build_object('day',t.day,'user_id',t.user_id,'type',t.training_type) order by t.user_id,t.training_type),'[]')
        from public.gym_training_preferences t where t.group_id=gid and t.day=w.day))
      from public.gym_workouts w where w.group_id=gid and w.day>=local_now::date
      and w.day+(w.hour*60)::integer*interval '1 minute'>local_now order by w.day,w.hour limit 1));
end $$;
revoke all on function public.gym_overview(date) from public,anon,authenticated;
grant execute on function public.gym_overview(date) to authenticated;
notify pgrst,'reload schema';
commit;
