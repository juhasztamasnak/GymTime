begin;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
insert into public.gym_profiles values(auth.uid(),'Tomi');
insert into public.gym_groups(id,name,owner_id) values('10000000-0000-0000-0000-000000000001','Test',auth.uid());
insert into public.gym_members(user_id,group_id) select auth.uid(),id from public.gym_groups;
insert into public.gym_workouts(group_id,day,hour) select id,current_date+9,17.5 from public.gym_groups;
set local role authenticated;
do $$ declare j jsonb:=public.gym_overview(date_trunc('week',now())::date); begin
 if j->'upcoming'->>'day' is distinct from (current_date+9)::text or j->>'weekly_goal' is distinct from '3' then raise exception 'Missing overview'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 if public.gym_overview(date_trunc('week',now())::date) is not null then raise exception 'Non-member'; end if;
end $$;
rollback;
