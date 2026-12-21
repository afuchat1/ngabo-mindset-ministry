-- Swipe to reply in support conversations and network group chats.
--
-- A message may point at an earlier message in the same conversation, so the
-- reader knows exactly which message was answered. The reference stays inside
-- its own conversation: the trigger below refuses a target from another ticket
-- or another group, and deleting the original leaves the reply in place with no
-- quote instead of removing the answer.

alter table public.support_messages
  add column if not exists reply_to_id uuid references public.support_messages(id) on delete set null;

alter table public.network_group_messages
  add column if not exists reply_to_id uuid references public.network_group_messages(id) on delete set null;

create index if not exists support_messages_reply_to_idx on public.support_messages (reply_to_id);
create index if not exists network_group_messages_reply_to_idx on public.network_group_messages (reply_to_id);

create or replace function public.chat_reply_same_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.reply_to_id is null then
    return new;
  end if;

  if tg_table_name = 'support_messages' then
    if not exists (
      select 1 from public.support_messages m
      where m.id = new.reply_to_id and m.ticket_id = new.ticket_id
    ) then
      raise exception 'That message is not part of this conversation' using errcode = '42501';
    end if;
  elsif tg_table_name = 'network_group_messages' then
    if not exists (
      select 1 from public.network_group_messages m
      where m.id = new.reply_to_id and m.group_id = new.group_id
    ) then
      raise exception 'That message is not part of this group' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.chat_reply_same_conversation() from public, anon, authenticated;

drop trigger if exists support_messages_reply_scope on public.support_messages;
create trigger support_messages_reply_scope
  before insert on public.support_messages
  for each row execute function public.chat_reply_same_conversation();

drop trigger if exists network_group_messages_reply_scope on public.network_group_messages;
create trigger network_group_messages_reply_scope
  before insert on public.network_group_messages
  for each row execute function public.chat_reply_same_conversation();

-- ---------------------------------------------------------------------------
-- Support replies carry the message they answer
-- ---------------------------------------------------------------------------

drop function if exists public.reply_to_member_support_ticket(uuid, text, text, text, text, bigint);
create function public.reply_to_member_support_ticket(
  p_ticket_id uuid,
  p_message text,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null,
  p_reply_to uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  message_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not exists (select 1 from public.member_profiles where user_id = auth.uid()) then
    raise exception 'Member profile not found';
  end if;
  if char_length(coalesce(p_message, '')) > 5000 then
    raise exception 'Message must be 5000 characters or fewer';
  end if;
  if char_length(btrim(coalesce(p_message, ''))) = 0 and p_attachment_path is null then
    raise exception 'Add a message or a file';
  end if;

  update public.support_tickets
  set status = 'open', updated_at = now()
  where id = p_ticket_id
    and user_id = auth.uid()
    and status <> 'resolved';

  if not found then
    raise exception 'Ticket not found or closed';
  end if;

  if not public.support_attachment_path_allowed(p_ticket_id, p_attachment_path) then
    raise exception 'Attachment does not belong to this conversation' using errcode = '42501';
  end if;

  insert into public.support_messages(
    ticket_id, sender_id, sender_role, body,
    attachment_path, attachment_name, attachment_mime, attachment_size, reply_to_id
  )
  values (
    p_ticket_id, auth.uid(), 'member', btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size, p_reply_to
  )
  returning id into message_id;

  return message_id;
end;
$$;

drop function if exists public.support_team_reply_to_ticket(uuid, text, boolean, text, text, text, bigint);
create function public.support_team_reply_to_ticket(
  p_ticket_id uuid,
  p_message text,
  p_resolve boolean default false,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null,
  p_reply_to uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  message_id uuid;
  ticket_status public.support_ticket_state;
begin
  if auth.uid() is null or not (
    public.has_role(auth.uid(), 'support'::public.app_role)
    or public.has_role(auth.uid(), 'staff'::public.app_role)
    or public.has_role(auth.uid(), 'admin'::public.app_role)
  ) then
    raise exception 'Support team access required' using errcode = '42501';
  end if;

  if char_length(coalesce(p_message, '')) > 5000 then
    raise exception 'Reply must be 5000 characters or fewer';
  end if;
  if char_length(btrim(coalesce(p_message, ''))) = 0 and p_attachment_path is null then
    raise exception 'Add a message or a file';
  end if;

  select status into ticket_status
  from public.support_tickets
  where id = p_ticket_id
  for update;

  if not found then raise exception 'Ticket not found'; end if;
  if ticket_status = 'resolved'::public.support_ticket_state then
    raise exception 'This support ticket is closed. Open a new request for further help.';
  end if;

  if not public.support_attachment_path_allowed(p_ticket_id, p_attachment_path) then
    raise exception 'Attachment does not belong to this conversation' using errcode = '42501';
  end if;

  insert into public.support_messages(
    ticket_id, sender_id, sender_role, body,
    attachment_path, attachment_name, attachment_mime, attachment_size, reply_to_id
  )
  values (
    p_ticket_id, auth.uid(), 'support'::public.support_sender_role, btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size, p_reply_to
  )
  returning id into message_id;

  update public.support_tickets
  set status = case when coalesce(p_resolve, false)
                    then 'resolved'::public.support_ticket_state
                    else 'awaiting_member'::public.support_ticket_state end,
      updated_at = now()
  where id = p_ticket_id;

  return message_id;
end;
$$;

drop function if exists public.admin_reply_to_support_ticket(uuid, text, boolean, text, text, text, bigint);
create function public.admin_reply_to_support_ticket(
  p_ticket_id uuid,
  p_message text,
  p_resolve boolean default false,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null,
  p_reply_to uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  message_id uuid;
  ticket_status public.support_ticket_state;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Admin required' using errcode = '42501';
  end if;

  if char_length(coalesce(p_message, '')) > 5000 then
    raise exception 'Reply must be 5000 characters or fewer';
  end if;
  if char_length(btrim(coalesce(p_message, ''))) = 0 and p_attachment_path is null then
    raise exception 'Add a message or a file';
  end if;

  select status into ticket_status
  from public.support_tickets
  where id = p_ticket_id
  for update;

  if not found then raise exception 'Ticket not found'; end if;
  if ticket_status = 'resolved'::public.support_ticket_state then
    raise exception 'This support ticket is closed. Open a new request for further help.';
  end if;

  if not public.support_attachment_path_allowed(p_ticket_id, p_attachment_path) then
    raise exception 'Attachment does not belong to this conversation' using errcode = '42501';
  end if;

  insert into public.support_messages(
    ticket_id, sender_id, sender_role, body,
    attachment_path, attachment_name, attachment_mime, attachment_size, reply_to_id
  )
  values (
    p_ticket_id, auth.uid(), 'admin', btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size, p_reply_to
  )
  returning id into message_id;

  update public.support_tickets
  set status = case when coalesce(p_resolve, false)
                    then 'resolved'::public.support_ticket_state
                    else 'awaiting_member'::public.support_ticket_state end,
      updated_at = now()
  where id = p_ticket_id;

  return message_id;
end;
$$;

revoke all on function public.reply_to_member_support_ticket(uuid, text, text, text, text, bigint, uuid) from public, anon;
revoke all on function public.support_team_reply_to_ticket(uuid, text, boolean, text, text, text, bigint, uuid) from public, anon;
revoke all on function public.admin_reply_to_support_ticket(uuid, text, boolean, text, text, text, bigint, uuid) from public, anon;
grant execute on function public.reply_to_member_support_ticket(uuid, text, text, text, text, bigint, uuid) to authenticated;
grant execute on function public.support_team_reply_to_ticket(uuid, text, boolean, text, text, text, bigint, uuid) to authenticated;
grant execute on function public.admin_reply_to_support_ticket(uuid, text, boolean, text, text, text, bigint, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The team dashboards also receive the message each reply answers
-- ---------------------------------------------------------------------------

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
      'id', m.id, 'sender_role', m.sender_role, 'body', m.body, 'created_at', m.created_at,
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
