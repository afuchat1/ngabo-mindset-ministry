-- Staff help maintain events and reminders: they may read everything and add or
-- edit entries, but they get no DELETE policy anywhere, so removals stay with
-- administrators.

-- Events: read every event (including drafts), add and edit.
drop policy if exists staff_events_read on public.events;
create policy staff_events_read on public.events for select to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role));

drop policy if exists staff_events_insert on public.events;
create policy staff_events_insert on public.events for insert to authenticated
with check (public.has_role((select auth.uid()), 'staff'::public.app_role));

drop policy if exists staff_events_update on public.events;
create policy staff_events_update on public.events for update to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role))
with check (public.has_role((select auth.uid()), 'staff'::public.app_role));

-- Cancelling a single occurrence of a recurring event is an edit, not a delete.
drop policy if exists staff_event_exceptions_read on public.event_occurrence_exceptions;
create policy staff_event_exceptions_read on public.event_occurrence_exceptions for select to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role));

drop policy if exists staff_event_exceptions_insert on public.event_occurrence_exceptions;
create policy staff_event_exceptions_insert on public.event_occurrence_exceptions for insert to authenticated
with check (public.has_role((select auth.uid()), 'staff'::public.app_role));

drop policy if exists staff_event_exceptions_update on public.event_occurrence_exceptions;
create policy staff_event_exceptions_update on public.event_occurrence_exceptions for update to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role))
with check (public.has_role((select auth.uid()), 'staff'::public.app_role));

-- Reminders: read every reminder, add and edit.
drop policy if exists staff_reminders_read on public.member_reminders;
create policy staff_reminders_read on public.member_reminders for select to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role));

drop policy if exists staff_reminders_insert on public.member_reminders;
create policy staff_reminders_insert on public.member_reminders for insert to authenticated
with check (public.has_role((select auth.uid()), 'staff'::public.app_role));

drop policy if exists staff_reminders_update on public.member_reminders;
create policy staff_reminders_update on public.member_reminders for update to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role))
with check (public.has_role((select auth.uid()), 'staff'::public.app_role));

-- Reminder delivery history stays readable so staff can see what was sent.
drop policy if exists staff_reminder_deliveries_read on public.reminder_notification_deliveries;
create policy staff_reminder_deliveries_read on public.reminder_notification_deliveries for select to authenticated
using (public.has_role((select auth.uid()), 'staff'::public.app_role));
