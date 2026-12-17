-- Chat attachments for support conversations and network group chats.
--
-- A message carries at most one file. The message row keeps the storage path and
-- the display metadata; the bytes live in the private `chat-attachments` bucket.
-- Paths are scoped to the conversation they belong to and the storage policies
-- only let that conversation's participants read or add files:
--   group/<group_id>/<file>        network group chat
--   support/<ticket_id>/<file>     an existing support conversation
--   draft/<user_id>/<file>         chosen before a new support ticket exists

alter table public.support_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_size bigint;

alter table public.network_group_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_size bigint;

-- A message carries text, a file, or both — never nothing.
alter table public.network_group_messages drop constraint if exists network_group_messages_body_check;
alter table public.network_group_messages add constraint network_group_messages_body_check
  check (char_length(btrim(body)) <= 3000 and (char_length(btrim(body)) >= 1 or attachment_path is not null));

alter table public.support_messages drop constraint if exists support_messages_body_check;
alter table public.support_messages add constraint support_messages_body_check
  check (char_length(body) <= 5000 and (char_length(btrim(body)) >= 1 or attachment_path is not null));

-- The four attachment values travel together, and a file is capped at 10 MB.
alter table public.support_messages drop constraint if exists support_messages_attachment_check;
alter table public.support_messages add constraint support_messages_attachment_check
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null
        and attachment_size between 1 and 10485760)
  );

alter table public.network_group_messages drop constraint if exists network_group_messages_attachment_check;
alter table public.network_group_messages add constraint network_group_messages_attachment_check
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null
        and attachment_size between 1 and 10485760)
  );

-- A group message may only point at a file in its own group folder.
alter table public.network_group_messages drop constraint if exists network_group_messages_attachment_scope_check;
alter table public.network_group_messages add constraint network_group_messages_attachment_scope_check
  check (attachment_path is null or attachment_path like ('group/' || group_id::text || '/%'));

-- Private bucket: images plus the common documents members share.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-attachments',
  'chat-attachments',
  false,
  10485760,
  array[
    'image/*',
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Chat participants read chat attachments" on storage.objects;
create policy "Chat participants read chat attachments"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-attachments'
  and (
    (
      (storage.foldername(name))[1] = 'group'
      and (
        exists (
          select 1 from public.network_group_members m
          where m.group_id::text = (storage.foldername(name))[2]
            and m.user_id = (select auth.uid())
        )
        or public.has_role((select auth.uid()), 'admin'::public.app_role)
        or public.has_role((select auth.uid()), 'support'::public.app_role)
      )
    )
    or (
      (storage.foldername(name))[1] = 'support'
      and (
        exists (
          select 1 from public.support_tickets t
          where t.id::text = (storage.foldername(name))[2]
            and t.user_id = (select auth.uid())
        )
        or public.has_role((select auth.uid()), 'admin'::public.app_role)
        or public.has_role((select auth.uid()), 'support'::public.app_role)
        or public.has_role((select auth.uid()), 'staff'::public.app_role)
      )
    )
    or (
      (storage.foldername(name))[1] = 'draft'
      and (
        (storage.foldername(name))[2] = (select auth.uid())::text
        or public.has_role((select auth.uid()), 'admin'::public.app_role)
        or public.has_role((select auth.uid()), 'support'::public.app_role)
        or public.has_role((select auth.uid()), 'staff'::public.app_role)
      )
    )
  )
);

drop policy if exists "Chat participants add chat attachments" on storage.objects;
create policy "Chat participants add chat attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-attachments'
  and (
    (
      (storage.foldername(name))[1] = 'group'
      and (
        exists (
          select 1 from public.network_group_members m
          where m.group_id::text = (storage.foldername(name))[2]
            and m.user_id = (select auth.uid())
        )
        or public.has_role((select auth.uid()), 'admin'::public.app_role)
        or public.has_role((select auth.uid()), 'support'::public.app_role)
      )
    )
    or (
      (storage.foldername(name))[1] = 'support'
      and (
        exists (
          select 1 from public.support_tickets t
          where t.id::text = (storage.foldername(name))[2]
            and t.user_id = (select auth.uid())
        )
        or public.has_role((select auth.uid()), 'admin'::public.app_role)
        or public.has_role((select auth.uid()), 'support'::public.app_role)
        or public.has_role((select auth.uid()), 'staff'::public.app_role)
      )
    )
    or (
      (storage.foldername(name))[1] = 'draft'
      and (storage.foldername(name))[2] = (select auth.uid())::text
    )
  )
);

drop policy if exists "Uploaders remove their chat attachments" on storage.objects;
create policy "Uploaders remove their chat attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-attachments'
  and owner_id = (select auth.uid())::text
);

-- A support message may only point at a file in its ticket folder, or at the
-- sender's own draft folder while the ticket is being created.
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
      or (coalesce(p_allow_draft, false) and p_attachment_path like ('draft/' || (select auth.uid())::text || '/%'))
$$;

revoke all on function public.support_attachment_path_allowed(uuid, text, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Support conversations: one optional attachment per message
-- ---------------------------------------------------------------------------

drop function if exists public.create_member_support_ticket(text, text);
create function public.create_member_support_ticket(
  p_subject text,
  p_message text,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  ticket uuid;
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

  insert into public.support_tickets(user_id, subject)
  values (auth.uid(), trim(p_subject))
  returning id into ticket;

  if not public.support_attachment_path_allowed(ticket, p_attachment_path, true) then
    raise exception 'Attachment does not belong to this conversation' using errcode = '42501';
  end if;

  insert into public.support_messages(
    ticket_id, sender_id, sender_role, body,
    attachment_path, attachment_name, attachment_mime, attachment_size
  )
  values (
    ticket, auth.uid(), 'member', btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size
  );

  return ticket;
end;
$$;

drop function if exists public.reply_to_member_support_ticket(uuid, text);
create function public.reply_to_member_support_ticket(
  p_ticket_id uuid,
  p_message text,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null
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
    attachment_path, attachment_name, attachment_mime, attachment_size
  )
  values (
    p_ticket_id, auth.uid(), 'member', btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size
  )
  returning id into message_id;

  return message_id;
end;
$$;

drop function if exists public.support_team_reply_to_ticket(uuid, text, boolean);
create function public.support_team_reply_to_ticket(
  p_ticket_id uuid,
  p_message text,
  p_resolve boolean default false,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null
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
    attachment_path, attachment_name, attachment_mime, attachment_size
  )
  values (
    p_ticket_id, auth.uid(), 'support'::public.support_sender_role, btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size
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

drop function if exists public.admin_reply_to_support_ticket(uuid, text, boolean);
create function public.admin_reply_to_support_ticket(
  p_ticket_id uuid,
  p_message text,
  p_resolve boolean default false,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size bigint default null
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
    attachment_path, attachment_name, attachment_mime, attachment_size
  )
  values (
    p_ticket_id, auth.uid(), 'admin', btrim(coalesce(p_message, '')),
    p_attachment_path, p_attachment_name, p_attachment_mime, p_attachment_size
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

revoke all on function public.create_member_support_ticket(text, text, text, text, text, bigint) from public, anon;
revoke all on function public.reply_to_member_support_ticket(uuid, text, text, text, text, bigint) from public, anon;
revoke all on function public.support_team_reply_to_ticket(uuid, text, boolean, text, text, text, bigint) from public, anon;
revoke all on function public.admin_reply_to_support_ticket(uuid, text, boolean, text, text, text, bigint) from public, anon;
grant execute on function public.create_member_support_ticket(text, text, text, text, text, bigint) to authenticated;
grant execute on function public.reply_to_member_support_ticket(uuid, text, text, text, text, bigint) to authenticated;
grant execute on function public.support_team_reply_to_ticket(uuid, text, boolean, text, text, text, bigint) to authenticated;
grant execute on function public.admin_reply_to_support_ticket(uuid, text, boolean, text, text, text, bigint) to authenticated;

-- The shared row validator rejected any support message under 1 character, which
-- would block a file-only reply. It now accepts a file in place of text.
create or replace function public.platform_validate() returns trigger language plpgsql set search_path=public as $function$ BEGIN
IF TG_TABLE_NAME='member_profiles' THEN
 IF length(trim(NEW.first_name)) NOT BETWEEN 1 AND 100 OR length(NEW.last_name)>100 OR length(NEW.phone)>40 OR length(NEW.country)>100 OR NEW.age IS NOT NULL AND NEW.age NOT BETWEEN 1 AND 120 OR NEW.gender NOT IN ('female','male','non_binary','other','prefer_not_to_say') THEN RAISE EXCEPTION 'Invalid member details'; END IF;
ELSIF TG_TABLE_NAME='courses' THEN
 IF length(trim(NEW.title)) NOT BETWEEN 1 AND 160 OR length(NEW.description)>1200 OR NEW.price<0 OR NEW.currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Invalid course details'; END IF;
ELSIF TG_TABLE_NAME='course_lessons' THEN
 IF length(trim(NEW.title)) NOT BETWEEN 1 AND 160 OR length(NEW.body)>50000 OR NEW.resource_url IS NOT NULL AND NEW.resource_url !~* '^https://[^/?#[:space:]@]+([/?#][^[:space:]]*)?$' THEN RAISE EXCEPTION 'Invalid lesson details'; END IF;
ELSIF TG_TABLE_NAME='quizzes' THEN
 IF length(trim(NEW.title)) NOT BETWEEN 1 AND 160 OR length(NEW.description)>1200 THEN RAISE EXCEPTION 'Invalid quiz details'; END IF;
ELSIF TG_TABLE_NAME='quiz_questions' THEN
 IF length(trim(NEW.prompt)) NOT BETWEEN 1 AND 1000 OR jsonb_typeof(NEW.choices)<>'array' OR jsonb_array_length(NEW.choices) NOT BETWEEN 2 AND 8 OR NEW.correct_index<0 OR NEW.correct_index>=jsonb_array_length(NEW.choices) THEN RAISE EXCEPTION 'Invalid question'; END IF;
ELSIF TG_TABLE_NAME='support_tickets' THEN
 IF length(trim(NEW.subject)) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Invalid ticket subject'; END IF;
ELSIF TG_TABLE_NAME='support_messages' THEN
 -- A support message may carry only a file, but never nothing at all.
 IF length(trim(coalesce(NEW.body,''))) > 5000
    OR (length(trim(coalesce(NEW.body,''))) = 0 AND NEW.attachment_path IS NULL) THEN
   RAISE EXCEPTION 'Invalid message';
 END IF;
END IF;
IF TG_TABLE_NAME NOT IN ('quiz_questions','support_messages') THEN NEW.updated_at=now(); END IF; RETURN NEW; END $function$;

-- ---------------------------------------------------------------------------
-- Conversations handed to the dashboards now carry attachment details
-- ---------------------------------------------------------------------------

create or replace function public.support_team_list_tickets()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare result jsonb;
begin
  if auth.uid() is null or not (
    public.has_role(auth.uid(), 'support'::public.app_role)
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
      'attachment_mime', m.attachment_mime, 'attachment_size', m.attachment_size
    ) order by m.created_at asc) from public.support_messages m where m.ticket_id = t.id), '[]'::jsonb)
  ) order by t.updated_at desc), '[]'::jsonb)
  into result from public.support_tickets t
  join public.member_profiles p on p.user_id = t.user_id;
  return result;
end;
$$;

revoke all on function public.support_team_list_tickets() from public, anon;
grant execute on function public.support_team_list_tickets() to authenticated;

create or replace function public.member_inbox_list()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_unread_count integer;
  v_unread_ticket_ids jsonb;
  v_items jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  with ticket_activity as (
    select
      t.id as ticket_id,
      team.latest_team_at,
      member.latest_member_at,
      coalesce(r.last_read_at, 'epoch'::timestamptz) as last_read_at
    from public.support_tickets t
    join lateral (
      select max(m.created_at) as latest_team_at
      from public.support_messages m
      where m.ticket_id = t.id
        and m.sender_role <> 'member'::public.support_sender_role
    ) team on team.latest_team_at is not null
    left join lateral (
      select max(m.created_at) as latest_member_at
      from public.support_messages m
      where m.ticket_id = t.id
        and m.sender_role = 'member'::public.support_sender_role
    ) member on true
    left join public.member_inbox_ticket_reads r
      on r.user_id = v_user_id and r.ticket_id = t.id
    where t.user_id = v_user_id
      and t.status <> 'resolved'::public.support_ticket_state
  ),
  unread as (
    select ticket_id, latest_team_at
    from ticket_activity
    where latest_team_at > coalesce(latest_member_at, 'epoch'::timestamptz)
      and latest_team_at > last_read_at
  )
  select count(*)::integer, coalesce(jsonb_agg(ticket_id), '[]'::jsonb)
    into v_unread_count, v_unread_ticket_ids
  from unread;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', inbox.id,
    'ticket_id', inbox.ticket_id,
    'subject', inbox.subject,
    'body', inbox.body,
    'created_at', inbox.created_at,
    'is_unread', true
  ) order by inbox.created_at desc), '[]'::jsonb)
    into v_items
  from (
    select
      latest_message.id,
      t.id as ticket_id,
      t.subject,
      -- A file-only reply still needs a readable preview.
      coalesce(nullif(btrim(latest_message.body), ''),
               'Shared a file: ' || coalesce(latest_message.attachment_name, 'attachment')) as body,
      latest_message.created_at
    from public.support_tickets t
    join lateral (
      select m.id, m.body, m.attachment_name, m.created_at
      from public.support_messages m
      where m.ticket_id = t.id
        and m.sender_role <> 'member'::public.support_sender_role
      order by m.created_at desc
      limit 1
    ) latest_message on true
    join lateral (
      select max(m.created_at) as latest_team_at
      from public.support_messages m
      where m.ticket_id = t.id
        and m.sender_role <> 'member'::public.support_sender_role
    ) team on true
    left join lateral (
      select max(m.created_at) as latest_member_at
      from public.support_messages m
      where m.ticket_id = t.id
        and m.sender_role = 'member'::public.support_sender_role
    ) member on true
    left join public.member_inbox_ticket_reads r
      on r.user_id = v_user_id and r.ticket_id = t.id
    where t.user_id = v_user_id
      and t.status <> 'resolved'::public.support_ticket_state
      and latest_message.created_at = team.latest_team_at
      and team.latest_team_at > coalesce(member.latest_member_at, 'epoch'::timestamptz)
      and team.latest_team_at > coalesce(r.last_read_at, 'epoch'::timestamptz)
    order by latest_message.created_at desc
    limit 30
  ) inbox;

  return jsonb_build_object(
    'unread_count', v_unread_count,
    'unread_ticket_ids', v_unread_ticket_ids,
    'items', v_items
  );
end;
$$;

revoke all on function public.member_inbox_list() from public, anon;
grant execute on function public.member_inbox_list() to authenticated;

-- Group chat rows are written straight from the client, so the send policy also
-- pins the attachment to the group's own folder.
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
  and (attachment_path is null or attachment_path like ('group/' || group_id::text || '/%'))
);
