-- Report tickets behave like every other chat: a reply can carry a picture or a
-- file, and can answer an earlier message. Files live in the private
-- chat-attachments bucket under report/<report_id>/, and pictures keep going to
-- the hosted cloud by the public https URL it returns.

alter table public.course_report_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime text,
  add column if not exists attachment_size bigint,
  add column if not exists reply_to_id uuid references public.course_report_messages(id) on delete set null;

create index if not exists course_report_messages_reply_to_idx
  on public.course_report_messages (reply_to_id);

-- A reply carries text, a file, or both — never nothing.
alter table public.course_report_messages drop constraint if exists course_report_messages_body_check;
alter table public.course_report_messages add constraint course_report_messages_body_check
  check (char_length(btrim(body)) <= 5000 and (char_length(btrim(body)) >= 1 or attachment_path is not null));

-- The four attachment values travel together, and a file is capped at 10 MB.
alter table public.course_report_messages drop constraint if exists course_report_messages_attachment_check;
alter table public.course_report_messages add constraint course_report_messages_attachment_check
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null
        and attachment_size between 1 and 10485760)
  );

-- A reply may only point at a file in its own ticket folder, or at the hosted
-- cloud location an image keeps.
alter table public.course_report_messages drop constraint if exists course_report_messages_attachment_scope_check;
alter table public.course_report_messages add constraint course_report_messages_attachment_scope_check
  check (
    attachment_path is null
    or attachment_path like ('report/' || report_id::text || '/%')
    or attachment_path ~* '^https://[^[:space:]]+$'
  );

-- The reply reference stays inside its own ticket.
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
  elsif tg_table_name = 'course_report_messages' then
    if not exists (
      select 1 from public.course_report_messages m
      where m.id = new.reply_to_id and m.report_id = new.report_id
    ) then
      raise exception 'That message is not part of this ticket' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.chat_reply_same_conversation() from public, anon, authenticated;

drop trigger if exists course_report_messages_reply_scope on public.course_report_messages;
create trigger course_report_messages_reply_scope
  before insert on public.course_report_messages
  for each row execute function public.chat_reply_same_conversation();

-- Only the member the ticket is written for, and the administrators, reach the
-- files of that ticket.
drop policy if exists "Report ticket participants read their files" on storage.objects;
create policy "Report ticket participants read their files"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = 'report'
  and (
    exists (
      select 1 from public.course_reports report
      where report.id::text = (storage.foldername(name))[2]
        and report.user_id = (select auth.uid())
    )
    or public.has_role((select auth.uid()), 'admin'::public.app_role)
  )
);

drop policy if exists "Report ticket participants add their files" on storage.objects;
create policy "Report ticket participants add their files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = 'report'
  and (
    exists (
      select 1 from public.course_reports report
      where report.id::text = (storage.foldername(name))[2]
        and report.user_id = (select auth.uid())
    )
    or public.has_role((select auth.uid()), 'admin'::public.app_role)
  )
);
