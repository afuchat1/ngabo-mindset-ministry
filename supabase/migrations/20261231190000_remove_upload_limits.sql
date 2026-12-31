-- Files now go straight to AfuCloud, so the platform no longer caps attachment
-- size. Keep the "all four values or none" rule and require a positive size.

alter table public.support_messages drop constraint if exists support_messages_attachment_check;
alter table public.support_messages add constraint support_messages_attachment_check
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null
        and attachment_size >= 1)
  );

alter table public.network_group_messages drop constraint if exists network_group_messages_attachment_check;
alter table public.network_group_messages add constraint network_group_messages_attachment_check
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null
        and attachment_size >= 1)
  );

alter table public.course_report_messages drop constraint if exists course_report_messages_attachment_check;
alter table public.course_report_messages add constraint course_report_messages_attachment_check
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null
        and attachment_size >= 1)
  );

-- The legacy private bucket is no longer used for new uploads; lift its limits too.
update storage.buckets
set file_size_limit = null,
    allowed_mime_types = null
where id = 'chat-attachments';
