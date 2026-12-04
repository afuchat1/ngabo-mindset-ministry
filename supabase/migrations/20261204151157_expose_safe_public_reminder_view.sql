create or replace view public.public_member_reminders
with (security_barrier = true)
as
select id, title, description, category, reminder_date, reminder_time,
       recurrence, recurrence_interval, recurrence_days, recurrence_until
from public.member_reminders
where visibility = 'public' and status = 'active';
revoke select on public.member_reminders from anon;
grant select on public.member_reminders to authenticated;
grant select on public.public_member_reminders to anon, authenticated;
