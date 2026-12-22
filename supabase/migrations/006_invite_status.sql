-- Tells a signed-in person whether they are already in the group an invite is for.
-- Returns nothing if they are not.
create function public.my_invite_status(p_code text) returns table (group_id uuid, status text)
language plpgsql stable security definer set search_path = '' as $$
declare g uuid := private.group_for_code(p_code);
begin
  return query select m.group_id, m.status from public.group_members m
    where m.group_id = g and m.user_id = auth.uid();
end $$;
revoke execute on function public.my_invite_status(text) from public, anon;
grant execute on function public.my_invite_status(text) to authenticated;
notify pgrst, 'reload schema';
