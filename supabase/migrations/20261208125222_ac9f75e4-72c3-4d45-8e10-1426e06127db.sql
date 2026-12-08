alter table public.member_reminders
  alter column notify_all_members set default true;

update public.member_reminders
set notify_all_members = true
where visibility = 'public'
  and notify_all_members = false;

alter table public.member_reminders
  add constraint member_reminders_public_notifications_check
  check (visibility <> 'public' or notify_all_members = true);