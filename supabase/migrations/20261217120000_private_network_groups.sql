-- Private network groups: an administrator can open a group chat that only the
-- selected members (and the team) can discover and read.
alter table public.network_groups add column if not exists is_private boolean not null default false;

-- Visibility: public groups stay open to approved members; private groups are
-- only returned to their members. Administrators and support still see every group.
drop policy if exists "Approved members and staff view active network groups" on public.network_groups;
create policy "Approved members and staff view active network groups"
on public.network_groups for select to authenticated
using (
  (
    is_active = true
    and (
      is_private = false
      or exists (
        select 1 from public.network_group_members m
        where m.group_id = network_groups.id and m.user_id = (select auth.uid())
      )
    )
  )
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'support'::public.app_role)
);

-- Administrators add and remove the people who take part in a private group.
drop policy if exists "Admins manage network group membership" on public.network_group_members;
create policy "Admins manage network group membership"
on public.network_group_members for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

drop policy if exists "Admins remove network group membership" on public.network_group_members;
create policy "Admins remove network group membership"
on public.network_group_members for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create index if not exists network_groups_private_idx on public.network_groups (is_private) where is_private;
