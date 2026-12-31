-- One inbox for everything sent to a member: support replies (already handled by
-- member_inbox_list) and reminders (member_notifications) now joined by report
-- tickets, certificate issues, newsletters, group chat messages, course comments,
-- membership approval and letters sent to a member's email.
-- Each trigger pushes a member_notifications row; opening the item in the inbox
-- sets read_at, so it clears itself from the inbox automatically.

create or replace function public.push_member_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_entity_type text,
  p_entity_id uuid
) returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
begin
  if p_user_id is null then
    return;
  end if;
  -- Keep one unread item per destination so a busy conversation does not flood the inbox.
  select id into v_id
  from public.member_notifications
  where user_id = p_user_id
    and entity_type = p_entity_type
    and entity_id is not distinct from p_entity_id
    and read_at is null
  order by created_at desc
  limit 1;
  if v_id is not null then
    update public.member_notifications
    set notification_type = p_type,
        title = coalesce(nullif(btrim(p_title), ''), title),
        body = coalesce(nullif(btrim(p_body), ''), body),
        created_at = now()
    where id = v_id;
  else
    insert into public.member_notifications (user_id, notification_type, title, body, entity_type, entity_id)
    values (
      p_user_id,
      p_type,
      coalesce(nullif(btrim(p_title), ''), 'New update'),
      coalesce(p_body, ''),
      p_entity_type,
      p_entity_id
    );
  end if;
end;
$$;

-- Report ticket created for a member.
create or replace function public.notify_course_report_created()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.push_member_notification(
    new.user_id,
    'course_report',
    new.title,
    coalesce(nullif(btrim(new.summary), ''), 'The NGABO team added a new report ticket for you.'),
    'course_report',
    new.id
  );
  return new;
end;
$$;

drop trigger if exists notify_course_report_created on public.course_reports;
create trigger notify_course_report_created
after insert on public.course_reports
for each row execute function public.notify_course_report_created();

-- Team reply on a member's report ticket.
create or replace function public.notify_course_report_message()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_user_id uuid;
  v_title text;
begin
  select user_id, title into v_user_id, v_title
  from public.course_reports
  where id = new.report_id;
  if v_user_id is null or new.author_id = v_user_id then
    return new;
  end if;
  perform public.push_member_notification(
    v_user_id,
    'report_reply',
    v_title,
    coalesce(nullif(btrim(new.body), ''), 'Shared a file: ' || coalesce(new.attachment_name, 'attachment')),
    'course_report',
    new.report_id
  );
  return new;
end;
$$;

drop trigger if exists notify_course_report_message on public.course_report_messages;
create trigger notify_course_report_message
after insert on public.course_report_messages
for each row execute function public.notify_course_report_message();

-- Certificate issued to a member.
create or replace function public.notify_certificate_issued()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.push_member_notification(
    new.user_id,
    'certificate',
    'Certificate issued · ' || coalesce(new.course_title, 'NGABO course'),
    coalesce(nullif(btrim(new.achievement), ''), 'Your certificate is ready in Reports & certificates.'),
    'certificate',
    new.id
  );
  return new;
end;
$$;

drop trigger if exists notify_certificate_issued on public.certificates;
create trigger notify_certificate_issued
after insert on public.certificates
for each row execute function public.notify_certificate_issued();

-- Newsletter sent to members.
create or replace function public.notify_newsletter_sent()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
begin
  if new.status = 'sent' and coalesce(old.status, '') <> 'sent' then
    for r in
      select user_id from public.member_profiles
      where approval_status = 'approved' and user_id is not null
    loop
      perform public.push_member_notification(
        r.user_id,
        'newsletter',
        new.subject,
        'A new ministry newsletter was sent to members.',
        'newsletter',
        new.id
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists notify_newsletter_sent on public.newsletters;
create trigger notify_newsletter_sent
after update on public.newsletters
for each row execute function public.notify_newsletter_sent();

-- New message in a community group.
create or replace function public.notify_group_message()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_group text;
  r record;
begin
  select name into v_group from public.network_groups where id = new.group_id;
  if v_group is null then
    return new;
  end if;
  for r in
    select user_id from public.network_group_members
    where group_id = new.group_id and user_id <> new.user_id
  loop
    perform public.push_member_notification(
      r.user_id,
      'group_message',
      v_group,
      coalesce(nullif(btrim(new.body), ''), 'Shared a file: ' || coalesce(new.attachment_name, 'attachment')),
      'network_group_message',
      new.group_id
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists notify_group_message on public.network_group_messages;
create trigger notify_group_message
after insert on public.network_group_messages
for each row execute function public.notify_group_message();

-- New comment on a course a member is enrolled in.
create or replace function public.notify_course_comment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_course text;
  r record;
begin
  select title into v_course from public.courses where id = new.course_id;
  for r in
    select user_id from public.course_enrollments
    where course_id = new.course_id and user_id <> new.user_id
  loop
    perform public.push_member_notification(
      r.user_id,
      'course_comment',
      coalesce(v_course, 'Course update'),
      'New comment: ' || left(btrim(new.body), 140),
      'course_comment',
      new.course_id
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists notify_course_comment on public.course_comments;
create trigger notify_course_comment
after insert on public.course_comments
for each row execute function public.notify_course_comment();

-- Membership approved.
create or replace function public.notify_member_approved()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.status = 'approved' and coalesce(old.status::text, '') <> 'approved' then
    perform public.push_member_notification(
      new.user_id,
      'member_approval',
      'Welcome to NGABO (MMA) Network & Ministries',
      'Your membership has been approved. Your member dashboard is now open.',
      'member_approval',
      new.id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists notify_member_approved on public.member_approvals;
create trigger notify_member_approved
after update on public.member_approvals
for each row execute function public.notify_member_approved();

-- Letter sent to a member's email address.
create or replace function public.notify_letter_sent()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
begin
  if new.status = 'sent' and coalesce(old.status, '') <> 'sent' and nullif(btrim(new.sent_to), '') is not null then
    for r in
      select user_id from public.member_profiles
      where lower(email) = lower(btrim(new.sent_to)) and user_id is not null
    loop
      perform public.push_member_notification(
        r.user_id,
        'letter',
        coalesce(nullif(btrim(new.subject), ''), 'Letter from NGABO'),
        'A letter was sent to you by the NGABO team.',
        'letter',
        new.id
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists notify_letter_sent on public.letters;
create trigger notify_letter_sent
after update on public.letters
for each row execute function public.notify_letter_sent();
