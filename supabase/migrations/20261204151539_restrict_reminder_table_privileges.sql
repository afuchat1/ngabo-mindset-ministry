revoke all on public.member_reminders from anon, authenticated;
grant select, insert, update, delete on public.member_reminders to authenticated;
revoke all on public.member_notifications from anon, authenticated;
grant select on public.member_notifications to authenticated;
grant update (read_at) on public.member_notifications to authenticated;
revoke all on public.reminder_notification_deliveries from anon, authenticated;
grant select on public.reminder_notification_deliveries to authenticated;
revoke all on public.public_member_reminders from anon, authenticated;
grant select on public.public_member_reminders to anon, authenticated;
