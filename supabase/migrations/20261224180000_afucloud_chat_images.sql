-- Chat images are hosted by AfuCloud (cloud.afuchat.com) and referenced by the
-- public URL it returns; every other file keeps living in the private
-- chat-attachments bucket. Both the group scope check and the support helper
-- now accept an https:// location — nothing else about the policies changes.

alter table public.network_group_messages drop constraint if exists network_group_messages_attachment_scope_check;
alter table public.network_group_messages add constraint network_group_messages_attachment_scope_check
  check (
    attachment_path is null
    or attachment_path like ('group/' || group_id::text || '/%')
    or attachment_path ~* '^https://[^[:space:]]+$'
  );

create or replace function public.support_attachment_path_allowed(
  p_ticket_id uuid, p_attachment_path text, p_allow_draft boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_attachment_path is null
      or p_attachment_path like ('support/' || p_ticket_id::text || '/%')
      or p_attachment_path ~* '^https://[^[:space:]]+$'
      or (coalesce(p_allow_draft, false) and p_attachment_path like ('draft/' || (select auth.uid())::text || '/%'))
$$;

revoke all on function public.support_attachment_path_allowed(uuid, text, boolean) from public, anon, authenticated;
