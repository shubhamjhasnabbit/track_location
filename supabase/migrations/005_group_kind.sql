-- Two kinds of group: family and friends. Existing groups start as family.
alter table public.groups add column kind text not null default 'family' check (kind in ('family', 'friends'));

drop function public.create_group(text);
create function public.create_group(p_name text, p_kind text default 'family') returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  insert into public.groups (name, kind) values (trim(p_name), p_kind) returning id into g;
  insert into public.group_members (group_id, user_id, role, status)
    values (g, auth.uid(), 'admin', 'active');
  return g;
end $$;

create function public.set_group_kind(p_group uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(p_group);
  update public.groups set kind = p_kind where id = p_group;
end $$;

revoke execute on function public.create_group(text, text), public.set_group_kind(uuid, text) from public, anon;
grant execute on function public.create_group(text, text), public.set_group_kind(uuid, text) to authenticated;
notify pgrst, 'reload schema';
