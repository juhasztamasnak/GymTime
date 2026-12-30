begin;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
insert into public.gym_profiles values(auth.uid(),'Tomi');
insert into public.gym_groups(id,name,owner_id) values('10000000-0000-0000-0000-000000000001','Test',auth.uid());
insert into public.gym_members(user_id,group_id) select auth.uid(),id from public.gym_groups;
insert into public.gym_push_devices(user_id,endpoint,p256dh,auth_key) values(auth.uid(),'test','fixture','fixture');
do $$ declare j jsonb; device uuid; gid uuid; wid uuid; begin
 if not public.gym_is_quiet(1320,420,'2026-12-01 21:00+00') or
   not public.gym_is_quiet(1320,420,'2026-07-01 02:15+00') or
   public.gym_is_quiet(1320,420,'2026-12-01 06:00+00') or
   public.gym_is_quiet(null,null,now()) then raise exception 'Quiet interval'; end if;
 j:=public.gym_push_state('test');
 if j->>'confirmed'<>'false' or j->>'cancelled'<>'false' or j->>'weekly'<>'false' or j->>'reminder_minutes'<>'60' then raise exception 'defaults'; end if;
 select id into device from public.gym_push_devices;
 select id into gid from public.gym_groups;
 insert into public.gym_availability(group_id,user_id,day,hour) values(gid,auth.uid(),current_date+2,18);
 insert into public.gym_workouts(group_id,day,hour) values(gid,current_date+2,18) returning notification_id into wid;
 insert into public.gym_push_jobs(device_id,group_id,kind,event_key,workout_id,workout_day,workout_hour,expires_at)
 select device,gid,'reminder',wid::text,wid,current_date+2,18,now()+interval '10 minutes' from generate_series(1,2) on conflict do nothing;
 if (select count(*) from public.gym_push_jobs where kind='reminder')<>1 then raise exception 'duplicates'; end if;
 update public.gym_attendance set attending=false;
 if jsonb_array_length(public.gym_push_claim())<>0 then raise exception 'withdrawn'; end if;
 update public.gym_attendance set attending=true;
 j:=public.gym_push_claim();
 if jsonb_array_length(j)<>1 or jsonb_array_length(public.gym_push_claim())<>0 then raise exception 'concurrent claim'; end if;
 if public.gym_push_ready((j->0->>'id')::uuid,(j->0->>'lease')::uuid,'test') then raise exception 'too early'; end if;
 perform public.gym_push_settings('test',false,false,60,false,1320,420);
 if public.gym_push_state('test')->>'quiet_start' is distinct from '1320' then raise exception 'settings'; end if;
 delete from public.gym_workouts;
 update public.gym_push_jobs set lease_until=null;
 if jsonb_array_length(public.gym_push_claim())<>0 then raise exception 'cancelled'; end if;
 if has_function_privilege('authenticated','public.gym_push_ready(uuid,uuid,text)','execute') then raise exception 'worker permission'; end if;
end $$;
rollback;
