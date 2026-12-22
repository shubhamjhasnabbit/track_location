-- Leave a group. An only admin can choose who takes over; if they choose nobody,
-- the person who joined first does (an adult before a child). All in one step.
create function public.leave_group(p_group uuid, p_new_admin uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare next_admin uuid := p_new_admin;
begin
  perform 1 from public.groups where id = p_group for update;
  if not private.is_member(p_group) then raise exception 'You are not in this group'; end if;
  if p_new_admin is not null then
    perform private.require_admin(p_group);
    if p_new_admin = auth.uid() or not exists (select 1 from public.group_members
        where group_id = p_group and user_id = p_new_admin and status = 'active') then
      raise exception 'Choose someone who is in this group';
    end if;
  elsif private.is_admin(p_group) and not exists (select 1 from public.group_members
      where group_id = p_group and user_id <> auth.uid() and role = 'admin' and status = 'active') then
    select m.user_id into next_admin
      from public.group_members m join public.profiles p on p.id = m.user_id
      where m.group_id = p_group and m.user_id <> auth.uid() and m.status = 'active'
      order by p.is_child, m.created_at, m.user_id limit 1;
  end if;
  update public.group_members set role = 'admin' where group_id = p_group and user_id = next_admin;
  perform public.remove_member(p_group, auth.uid());
end $$;
revoke execute on function public.leave_group(uuid, uuid) from public, anon;
grant execute on function public.leave_group(uuid, uuid) to authenticated;
