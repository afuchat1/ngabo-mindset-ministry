-- Reminders can now be addressed to administrators only.
-- Member-specific and all-member reminders keep notifying administrators too;
-- the existing dispatch function already unions every administrator into the
-- recipient list for each reminder, so only the visibility constraint changes.
alter table public.member_reminders drop constraint if exists member_reminders_visibility_check;
alter table public.member_reminders
  add constraint member_reminders_visibility_check
  check (visibility in ('public', 'member', 'admins'));

alter table public.member_reminders drop constraint if exists member_reminders_visibility_member_check;
alter table public.member_reminders
  add constraint member_reminders_visibility_member_check
  check (
    (visibility in ('public', 'admins') and member_user_id is null)
    or (visibility = 'member' and member_user_id is not null)
  );
