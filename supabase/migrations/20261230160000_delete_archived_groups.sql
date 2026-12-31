-- Deleting an archived group.
--
-- Archiving hides a group from members; deleting is permanent and removes the
-- conversation with it. The function is SECURITY DEFINER because the group and
-- its messages are read-scoped to members, so an administrator needs a
-- deliberate, role-checked path to remove the whole conversation.

create or replace function public.admin_delete_network_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Administrator access required';
  end if;

  if not exists (
    select 1 from public.network_groups where id = p_group_id and is_active = false
  ) then
    raise exception 'Only archived groups can be deleted';
  end if;

  delete from public.network_group_messages where group_id = p_group_id;
  delete from public.network_group_members where group_id = p_group_id;
  delete from public.network_groups where id = p_group_id;
end;
$$;

revoke all on function public.admin_delete_network_group(uuid) from public;
grant execute on function public.admin_delete_network_group(uuid) to authenticated;
