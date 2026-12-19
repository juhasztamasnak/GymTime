-- GymTime 0.6.0. Run after Sprint 5 in the existing project.
begin;
create table if not exists public.gym_training_preferences (
  group_id uuid not null,
  user_id uuid not null,
  day date not null,
  training_type text not null check (training_type in ('push','pull','legs','chest','back','shoulders','biceps','triceps')),
  primary key (group_id,day,user_id,training_type),
  foreign key (user_id,group_id) references public.gym_members(user_id,group_id) on delete cascade
);
create index if not exists gym_training_member_idx on public.gym_training_preferences(user_id,group_id);
alter table public.gym_training_preferences enable row level security;
revoke all on public.gym_training_preferences from public, anon, authenticated;

drop trigger if exists gym_schedule_notify on public.gym_training_preferences;
create trigger gym_schedule_notify after insert or delete on public.gym_training_preferences
  for each row execute function public.gym_schedule_notify();

-- Each click only changes one choice belonging to the authenticated member.
create or replace function public.gym_set_training_preference(p_group uuid,p_day date,p_type text,p_selected boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_day is null or not isfinite(p_day) or p_type is null or p_selected is null
    or p_type not in ('push','pull','legs','chest','back','shoulders','biceps','triceps')
    then raise exception 'INVALID_TRAINING'; end if;
  perform 1 from public.gym_members where user_id=uid and group_id=p_group for update;
  if not found then raise exception 'GROUP_REQUIRED'; end if;
  if p_day < (now() at time zone 'Europe/Budapest')::date then raise exception 'PAST_DAY'; end if;
  if p_selected then
    insert into public.gym_training_preferences(group_id,user_id,day,training_type)
      values(p_group,uid,p_day,p_type) on conflict do nothing;
  else
    delete from public.gym_training_preferences
      where group_id=p_group and user_id=uid and day=p_day and training_type=p_type;
  end if;
end $$;
revoke execute on function public.gym_set_training_preference(uuid,date,text,boolean) from public, anon, authenticated;
grant execute on function public.gym_set_training_preference(uuid,date,text,boolean) to authenticated;

-- Extend the current weekly snapshot without changing existing fields or RPCs.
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
    'workouts',(select coalesce(jsonb_agg(jsonb_build_object('day',w.day,'hour',w.hour) order by w.day,w.hour),
      '[]'::jsonb) from public.gym_workouts w where w.group_id=grp.id and w.day>=p_week and w.day<p_week+7)
  );
end $$;

revoke execute on function public.gym_schedule(date) from public, anon, authenticated;
grant execute on function public.gym_schedule(date) to authenticated;
notify pgrst, 'reload schema';
commit;
