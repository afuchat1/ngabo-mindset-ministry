-- The support team dashboard needs each message's sender so replies from two
-- different administrators are not treated as the same person.
create or replace function public.support_team_list_tickets()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare result jsonb;
begin
  if auth.uid() is null or not (
    public.has_role(auth.uid(), 'support'::public.app_role)
    or public.has_role(auth.uid(), 'staff'::public.app_role)
    or public.has_role(auth.uid(), 'admin'::public.app_role)
  ) then raise exception 'Support team access required' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'ticket_number', t.ticket_number, 'subject', t.subject,
    'status', t.status, 'user_id', t.user_id, 'created_at', t.created_at,
    'updated_at', t.updated_at,
    'member', jsonb_build_object('user_id', p.user_id, 'first_name', p.first_name,
                                 'last_name', p.last_name, 'email', p.email),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'sender_id', m.sender_id, 'sender_role', m.sender_role, 'body', m.body,
      'created_at', m.created_at,
      'attachment_path', m.attachment_path, 'attachment_name', m.attachment_name,
      'attachment_mime', m.attachment_mime, 'attachment_size', m.attachment_size,
      'reply_to_id', m.reply_to_id
    ) order by m.created_at asc) from public.support_messages m where m.ticket_id = t.id), '[]'::jsonb)
  ) order by t.updated_at desc), '[]'::jsonb)
  into result from public.support_tickets t
  join public.member_profiles p on p.user_id = t.user_id;
  return result;
end;
$$;

revoke all on function public.support_team_list_tickets() from public, anon;
grant execute on function public.support_team_list_tickets() to authenticated;
