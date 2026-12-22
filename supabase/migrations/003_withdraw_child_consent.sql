-- A parent (group admin) takes back their consent: the child's sharing stops at once.
create function public.withdraw_child_consent(p_group uuid, p_child uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(p_group);
  if exists (select 1 from public.profiles where id = auth.uid() and is_child) then
    raise exception 'A parent must do this';
  end if;
  if not exists (select 1 from public.profiles where id = p_child and is_child) then
    raise exception 'This is not a child account';
  end if;
  update public.group_members set guardian_consent_at = null, guardian_id = null, sharing = false
    where group_id = p_group and user_id = p_child;
  delete from public.live_positions where group_id = p_group and user_id = p_child;
end $$;
revoke execute on function public.withdraw_child_consent(uuid, uuid) from public, anon;
grant execute on function public.withdraw_child_consent(uuid, uuid) to authenticated;
