-- AfuCloud images are stored as their public https URL, so the insert policy for
-- network group messages must accept one exactly like the table's scope check
-- does. Everything else about the policy is unchanged.

drop policy if exists "Members and staff send network group messages" on public.network_group_messages;
create policy "Members and staff send network group messages"
on public.network_group_messages for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    exists (select 1 from public.network_group_members m where m.group_id = network_group_messages.group_id and m.user_id = (select auth.uid()))
    or public.has_role((select auth.uid()), 'admin'::public.app_role)
    or public.has_role((select auth.uid()), 'support'::public.app_role)
  )
  and (
    exists (select 1 from public.member_profiles p where p.user_id = (select auth.uid()) and p.email_verified_at is not null and p.approval_status = 'approved'::public.member_approval_state)
    or public.has_role((select auth.uid()), 'admin'::public.app_role)
    or public.has_role((select auth.uid()), 'support'::public.app_role)
  )
  and (
    attachment_path is null
    or attachment_path like ('group/' || group_id::text || '/%')
    or attachment_path ~* '^https://[^[:space:]]+$'
  )
);
