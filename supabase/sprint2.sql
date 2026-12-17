-- GymTime Sprint 2. Run as postgres in a NEW Supabase project SQL Editor.
begin;
create table if not exists public.gym_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 32)
);
create table if not exists public.gym_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 48),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  invite_expires_at timestamptz not null default now() + interval '7 days'
);
create table if not exists public.gym_members (
  user_id uuid primary key references public.gym_profiles(user_id) on delete cascade,
  group_id uuid not null references public.gym_groups(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index if not exists gym_members_group_idx on public.gym_members(group_id);

-- No direct client table access. RLS denies all; only the narrow RPCs below grant access.
alter table public.gym_profiles enable row level security;
alter table public.gym_groups enable row level security;
alter table public.gym_members enable row level security;
revoke all on public.gym_profiles, public.gym_groups, public.gym_members from public, anon, authenticated;

create or replace function public.gym_dashboard()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); grp public.gym_groups; result jsonb;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.gym_profiles(user_id, display_name) values(uid, 'Edzőtárs')
    on conflict (user_id) do nothing;
  select g.* into grp from public.gym_groups g
    join public.gym_members m on m.group_id=g.id where m.user_id=uid;
  select jsonb_build_object('name', p.display_name, 'group', null) into result
    from public.gym_profiles p where p.user_id=uid;
  if grp.id is not null then
    result := jsonb_set(result, '{group}', jsonb_build_object(
      'name', grp.name, 'is_owner', grp.owner_id=uid,
      'invite_code', case when grp.owner_id=uid then grp.invite_code end,
      'invite_expires_at', case when grp.owner_id=uid then grp.invite_expires_at end,
      'members', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', p.display_name, 'is_self', m.user_id=uid, 'is_owner', m.user_id=grp.owner_id
      ) order by m.joined_at, m.user_id), '[]'::jsonb)
        from public.gym_members m join public.gym_profiles p on p.user_id=m.user_id
        where m.group_id=grp.id)
    ));
  end if;
  return result;
end $$;

create or replace function public.gym_set_name(p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 32 then raise exception 'INVALID_NAME'; end if;
  insert into public.gym_profiles(user_id, display_name) values(uid, btrim(p_name))
    on conflict (user_id) do update set display_name=excluded.display_name;
  return public.gym_dashboard();
end $$;

create or replace function public.gym_create_group(p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 48 then raise exception 'INVALID_NAME'; end if;
  perform public.gym_dashboard();
  -- Serialize membership changes by locking this user's profile.
  perform 1 from public.gym_profiles where user_id=uid for update;
  if exists(select 1 from public.gym_members where user_id=uid) then raise exception 'ALREADY_MEMBER'; end if;
  insert into public.gym_groups(name, owner_id) values(btrim(p_name), uid) returning id into gid;
  insert into public.gym_members(user_id, group_id) values(uid, gid);
  return public.gym_dashboard();
end $$;

create or replace function public.gym_join_group(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_code is null or lower(btrim(p_code)) !~ '^[0-9a-f]{32}$' then raise exception 'INVALID_INVITE'; end if;
  perform public.gym_dashboard();
  perform 1 from public.gym_profiles where user_id=uid for update;
  if exists(select 1 from public.gym_members where user_id=uid) then raise exception 'ALREADY_MEMBER'; end if;
  select id into gid from public.gym_groups where invite_code=lower(btrim(p_code))
    and invite_expires_at>now() for update;
  if gid is null then raise exception 'INVALID_INVITE'; end if;
  insert into public.gym_members(user_id, group_id) values(uid, gid);
  return public.gym_dashboard();
end $$;

create or replace function public.gym_rotate_invite()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.gym_groups set invite_code=replace(gen_random_uuid()::text, '-', ''),
    invite_expires_at=now()+interval '7 days' where owner_id=uid;
  if not found then raise exception 'OWNER_REQUIRED'; end if;
  return public.gym_dashboard();
end $$;

create or replace function public.gym_leave_group()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform 1 from public.gym_profiles where user_id=uid for update;
  if exists(select 1 from public.gym_groups where owner_id=uid) then raise exception 'OWNER_CANNOT_LEAVE'; end if;
  delete from public.gym_members where user_id=uid;
  return public.gym_dashboard();
end $$;

revoke execute on function public.gym_dashboard(), public.gym_set_name(text),
  public.gym_create_group(text), public.gym_join_group(text), public.gym_rotate_invite(),
  public.gym_leave_group() from public, anon, authenticated;
grant execute on function public.gym_dashboard(), public.gym_set_name(text),
  public.gym_create_group(text), public.gym_join_group(text), public.gym_rotate_invite(),
  public.gym_leave_group() to authenticated;
commit;
