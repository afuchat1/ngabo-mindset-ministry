drop policy if exists member_reminders_read_visible on public.member_reminders;
create policy member_reminders_read_visible on public.member_reminders for select to anon, authenticated
using (
  (visibility = 'public' and status = 'active')
  or (auth.uid() is not null and member_user_id = auth.uid() and status = 'active')
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
);
drop policy if exists active_events on public.events;
create policy active_events on public.events for select to anon, authenticated
using (publication_status = 'published' and recurrence = 'none' and starts_at <= now() and ends_at > now() and destination_url is not null);
