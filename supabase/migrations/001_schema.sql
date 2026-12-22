-- FamCircle tables and privacy rules.
-- People read through row level security, and write only through the functions below.

create schema if not exists private;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  is_child boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid references public.groups on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  status text not null default 'pending' check (status in ('pending', 'active')),
  sharing boolean not null default false,
  consent_at timestamptz,            -- when this person agreed to share here
  guardian_consent_at timestamptz,   -- when a parent agreed for a child
  guardian_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id),
  check (not sharing or (status = 'active' and consent_at is not null))
);
create index on public.group_members (user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz
);
create index on public.invites (group_id);

-- Latest position, one row per person per group. Removed when sharing stops.
create table public.live_positions (
  group_id uuid,
  user_id uuid,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy real check (accuracy >= 0),
  recorded_at timestamptz not null default now(),
  primary key (group_id, user_id),
  foreign key (group_id, user_id) references public.group_members on delete cascade
);

-- History, stored per group: a group only ever sees times it was shared with.
-- Leaving or being removed deletes that person's history in the group.
create table public.locations (
  id bigint generated always as identity primary key,
  group_id uuid not null,
  user_id uuid not null,
  lat double precision not null,
  lng double precision not null,
  accuracy real,
  recorded_at timestamptz not null default now(),
  foreign key (group_id, user_id) references public.group_members on delete cascade
);
create index on public.locations (group_id, user_id, recorded_at desc);
create index on public.locations (recorded_at);

-- Helpers -------------------------------------------------------------------

create function private.is_member(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members
    where group_id = g and user_id = auth.uid() and status = 'active');
$$;

create function private.is_admin(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members
    where group_id = g and user_id = auth.uid() and status = 'active' and role = 'admin');
$$;

-- I can see people in my groups. Someone still waiting is visible to admins only.
create function private.can_see_person(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = auth.uid() or exists (
    select 1 from public.group_members me
    join public.group_members them on them.group_id = me.group_id
    where me.user_id = auth.uid() and me.status = 'active' and them.user_id = p
      and (them.status = 'active' or me.role = 'admin'));
$$;

create function private.require_admin(g uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin(g) then raise exception 'Only a group admin can do this'; end if;
end $$;

-- Row level security --------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.invites enable row level security;
alter table public.live_positions enable row level security;
alter table public.locations enable row level security;

revoke all on public.profiles, public.groups, public.group_members, public.invites,
  public.live_positions, public.locations from anon, authenticated;
grant select on public.profiles, public.groups, public.group_members, public.invites,
  public.live_positions, public.locations to authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy "see people in my groups" on public.profiles for select to authenticated
  using (private.can_see_person(id));
create policy "rename myself" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "see my groups" on public.groups for select to authenticated
  using (private.is_member(id));
create policy "see members" on public.group_members for select to authenticated
  using (user_id = (select auth.uid())
    or private.is_admin(group_id)
    or (status = 'active' and private.is_member(group_id)));
create policy "admins see invites" on public.invites for select to authenticated
  using (private.is_admin(group_id));
create policy "members see live positions" on public.live_positions for select to authenticated
  using (private.is_member(group_id));
create policy "members see recent history" on public.locations for select to authenticated
  using (recorded_at > now() - interval '7 days' and private.is_member(group_id));

-- Accounts ------------------------------------------------------------------

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, is_child) values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 60), ''), 'New member'),
    coalesce(new.raw_user_meta_data ->> 'is_child', '') = 'true');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Groups and members --------------------------------------------------------

create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  insert into public.groups (name) values (trim(p_name)) returning id into g;
  insert into public.group_members (group_id, user_id, role, status)
    values (g, auth.uid(), 'admin', 'active');
  return g;
end $$;

create function public.create_invite(p_group uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(left(replace(gen_random_uuid()::text, '-', ''), 10));
begin
  perform private.require_admin(p_group);
  insert into public.invites (group_id, code) values (p_group, c);
  return c;
end $$;

create function public.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin((select group_id from public.invites where id = p_invite));
  update public.invites set revoked_at = now() where id = p_invite;
end $$;

create function private.group_for_code(p_code text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare g uuid;
begin
  select group_id into g from public.invites
    where code = upper(trim(p_code)) and revoked_at is null and expires_at > now();
  if g is null then raise exception 'This invite is not valid or has expired'; end if;
  return g;
end $$;

-- What an invited person sees before accepting.
create function public.preview_invite(p_code text) returns table (group_name text, member_names text[])
language plpgsql stable security definer set search_path = '' as $$
declare g uuid := private.group_for_code(p_code);
begin
  return query
    select gr.name, array_agg(p.display_name order by m.created_at)
    from public.groups gr
    join public.group_members m on m.group_id = gr.id and m.status = 'active'
    join public.profiles p on p.id = m.user_id
    where gr.id = g group by gr.name;
end $$;

create function public.request_join(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid := private.group_for_code(p_code);
begin
  insert into public.group_members (group_id, user_id) values (g, auth.uid())
    on conflict do nothing;
  return g;
end $$;

create function public.approve_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(p_group);
  update public.group_members set status = 'active'
    where group_id = p_group and user_id = p_user and status = 'pending';
end $$;

create function private.require_other_admin(g uuid, u uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.group_members
      where group_id = g and user_id <> u and role = 'admin' and status = 'active') then
    raise exception 'Make someone else an admin first';
  end if;
end $$;

create function public.set_role(p_group uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups where id = p_group for update;
  perform private.require_admin(p_group);
  if p_role <> 'admin' then perform private.require_other_admin(p_group, p_user); end if;
  update public.group_members set role = p_role
    where group_id = p_group and user_id = p_user and status = 'active';
end $$;

-- An admin removes someone (or declines a request), or a person leaves.
create function public.remove_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups where id = p_group for update;
  if p_user is distinct from auth.uid() then perform private.require_admin(p_group); end if;
  if exists (select 1 from public.group_members where group_id = p_group and user_id = p_user and role = 'admin')
    and exists (select 1 from public.group_members where group_id = p_group and user_id <> p_user and status = 'active') then
    perform private.require_other_admin(p_group, p_user);
  end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  delete from public.groups g where g.id = p_group and not exists (
    select 1 from public.group_members m where m.group_id = g.id and m.status = 'active');
end $$;

-- Sharing -------------------------------------------------------------------

-- A parent (group admin) agrees that a child may share in this group.
create function public.confirm_child_consent(p_group uuid, p_child uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(p_group);
  if p_child = auth.uid() or exists (select 1 from public.profiles where id = auth.uid() and is_child) then
    raise exception 'A parent must confirm this';
  end if;
  update public.group_members set guardian_consent_at = now(), guardian_id = auth.uid()
    where group_id = p_group and user_id = p_child and status = 'active';
end $$;

-- Only ever changes the caller's own sharing: nobody can switch on someone else's.
create function public.set_sharing(p_group uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(p_group) then raise exception 'You are not in this group'; end if;
  if p_on and exists (
      select 1 from public.group_members m join public.profiles p on p.id = m.user_id
      where m.group_id = p_group and m.user_id = auth.uid()
        and p.is_child and m.guardian_consent_at is null) then
    raise exception 'A parent needs to confirm sharing first';
  end if;
  update public.group_members
    set sharing = p_on, consent_at = case when p_on then now() else consent_at end
    where group_id = p_group and user_id = auth.uid();
  if not p_on then
    delete from public.live_positions where group_id = p_group and user_id = auth.uid();
  end if;
end $$;

-- Saves my position in every group I share with. The server sets the time.
-- History gets a point after moving about 25 metres, or every 5 minutes.
create function public.share_location(p_lat double precision, p_lng double precision, p_accuracy real default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare m record; last record; n integer := 0;
begin
  for m in select group_id from public.group_members
      where user_id = auth.uid() and sharing and status = 'active' order by group_id for update loop
    n := n + 1;
    insert into public.live_positions (group_id, user_id, lat, lng, accuracy)
      values (m.group_id, auth.uid(), p_lat, p_lng, p_accuracy)
      on conflict (group_id, user_id) do update
      set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, recorded_at = now();
    select lat, lng, recorded_at into last from public.locations
      where group_id = m.group_id and user_id = auth.uid() order by recorded_at desc limit 1;
    if not found or last.recorded_at < now() - interval '5 minutes'
      or sqrt(power((p_lat - last.lat) * 111320, 2)
        + power((p_lng - last.lng) * 111320 * cos(radians(p_lat)), 2)) > 25 then
      insert into public.locations (group_id, user_id, lat, lng, accuracy)
        values (m.group_id, auth.uid(), p_lat, p_lng, p_accuracy);
    end if;
  end loop;
  return n;
end $$;

-- Deleting ------------------------------------------------------------------

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select group_id from public.group_members where user_id = auth.uid() order by group_id loop
    perform 1 from public.groups where id = m.group_id for update;
    -- If I am the only admin, the longest-standing adult takes over (or a child if no adult).
    if private.is_admin(m.group_id) and not exists (select 1 from public.group_members
        where group_id = m.group_id and user_id <> auth.uid() and role = 'admin' and status = 'active') then
      update public.group_members set role = 'admin' where group_id = m.group_id and user_id = (
        select gm.user_id from public.group_members gm join public.profiles p on p.id = gm.user_id
        where gm.group_id = m.group_id and gm.user_id <> auth.uid() and gm.status = 'active'
        order by p.is_child, gm.created_at limit 1);
    end if;
    perform public.remove_member(m.group_id, auth.uid());
  end loop;
  delete from auth.users where id = auth.uid();
end $$;

create function private.delete_old_locations() returns void
language sql security definer set search_path = '' as $$
  delete from public.locations where recorded_at < now() - interval '7 days';
  delete from public.live_positions where recorded_at < now() - interval '7 days';
$$;

-- Function access: signed-in people only ------------------------------------

revoke execute on all functions in schema public, private from public, anon, authenticated;
grant execute on function private.is_member(uuid), private.is_admin(uuid), private.can_see_person(uuid) to authenticated;
grant execute on function
  public.create_group(text), public.create_invite(uuid), public.revoke_invite(uuid),
  public.preview_invite(text), public.request_join(text), public.approve_member(uuid, uuid),
  public.set_role(uuid, uuid, text), public.remove_member(uuid, uuid),
  public.confirm_child_consent(uuid, uuid), public.set_sharing(uuid, boolean),
  public.share_location(double precision, double precision, real), public.delete_my_account()
  to authenticated;

-- Live updates
alter publication supabase_realtime add table public.live_positions, public.group_members;
