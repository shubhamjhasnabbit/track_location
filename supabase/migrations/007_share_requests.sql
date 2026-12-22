-- "Concatenate": a member asks everyone in the group to share, so all are on one map.
-- This only asks. Each person still agrees and turns on their own sharing.
create table public.share_requests (
  group_id uuid primary key references public.groups on delete cascade,
  requested_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
alter table public.share_requests enable row level security;
revoke all on public.share_requests from anon, authenticated;
grant select on public.share_requests to authenticated;
create policy "members see requests" on public.share_requests for select to authenticated
  using (private.is_member(group_id));

create function public.ask_to_share(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(p_group) then raise exception 'You are not in this group'; end if;
  insert into public.share_requests as r (group_id, requested_by) values (p_group, auth.uid())
    on conflict (group_id) do update set requested_by = excluded.requested_by, created_at = now()
    where r.created_at < now() - interval '1 minute';
  if not found then raise exception 'Everyone was asked a moment ago. Wait a minute, then try again'; end if;
end $$;
revoke execute on function public.ask_to_share(uuid) from public, anon;
grant execute on function public.ask_to_share(uuid) to authenticated;

alter publication supabase_realtime add table public.share_requests;
notify pgrst, 'reload schema';
