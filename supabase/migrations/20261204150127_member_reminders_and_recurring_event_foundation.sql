-- Member reminders and notification foundation; additive to existing NGABO tables.
create table if not exists public.member_reminders (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  description text not null default '',
  category text not null default 'other' check (category in ('birthday','anniversary','event','other')),
  visibility text not null default 'public' check (visibility in ('public','member')),
  member_user_id uuid references public.member_profiles(user_id) on delete set null,
  reminder_date date not null,
  reminder_time time,
  timezone text not null default 'Africa/Kampala',
  recurrence text not null default 'none' check (recurrence in ('none','daily','weekly','monthly','yearly','custom')),
  recurrence_interval integer not null default 1 check (recurrence_interval between 1 and 365),
  recurrence_days smallint[] not null default '{}',
  recurrence_until date,
  notify_all_members boolean not null default false,
  status text not null default 'active' check (status in ('active','paused','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_reminders_visibility_member_check check (
    (visibility = 'public' and member_user_id is null)
    or (visibility = 'member' and member_user_id is not null)
  ),
  constraint member_reminders_recurrence_until_check check (recurrence_until is null or recurrence_until >= reminder_date),
  constraint member_reminders_recurrence_days_check check (cardinality(recurrence_days) <= 7 and recurrence_days <@ array[0,1,2,3,4,5,6]::smallint[])
);
create index if not exists member_reminders_active_date_idx on public.member_reminders (status, reminder_date);
create index if not exists member_reminders_member_idx on public.member_reminders (member_user_id) where member_user_id is not null;
create index if not exists member_reminders_category_idx on public.member_reminders (category, visibility, status);

create table if not exists public.member_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null default '',
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists member_notifications_user_created_idx on public.member_notifications (user_id, created_at desc);
create index if not exists member_notifications_unread_idx on public.member_notifications (user_id, created_at desc) where read_at is null;

create table if not exists public.reminder_notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  reminder_id uuid not null references public.member_reminders(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_date date not null,
  warning_level text not null check (warning_level in ('month','week','day','event_day')),
  notification_id uuid references public.member_notifications(id) on delete set null,
  delivered_at timestamptz not null default now(),
  unique (reminder_id, recipient_user_id, occurrence_date, warning_level)
);
create index if not exists reminder_deliveries_reminder_date_idx on public.reminder_notification_deliveries (reminder_id, occurrence_date desc);

alter table public.events
  add column if not exists occurrence_starts_at timestamptz,
  add column if not exists occurrence_ends_at timestamptz,
  add column if not exists event_timezone text not null default 'Africa/Kampala',
  add column if not exists recurrence text not null default 'none',
  add column if not exists recurrence_interval integer not null default 1,
  add column if not exists recurrence_days smallint[] not null default '{}',
  add column if not exists recurrence_until date,
  add column if not exists display_start_time time,
  add column if not exists display_end_time time,
  add column if not exists publication_status text not null default 'published';

alter table public.events drop constraint if exists events_recurrence_check;
alter table public.events add constraint events_recurrence_check check (recurrence in ('none','daily','weekly','monthly','yearly','custom'));
alter table public.events drop constraint if exists events_recurrence_interval_check;
alter table public.events add constraint events_recurrence_interval_check check (recurrence_interval between 1 and 365);
alter table public.events drop constraint if exists events_publication_status_check;
alter table public.events add constraint events_publication_status_check check (publication_status in ('draft','published','paused','cancelled'));
alter table public.events drop constraint if exists events_recurrence_days_check;
alter table public.events add constraint events_recurrence_days_check check (cardinality(recurrence_days) <= 7 and recurrence_days <@ array[0,1,2,3,4,5,6]::smallint[]);
create index if not exists events_publication_window_idx on public.events (publication_status, starts_at, ends_at);

alter table public.member_reminders enable row level security;
alter table public.member_notifications enable row level security;
alter table public.reminder_notification_deliveries enable row level security;

drop policy if exists member_reminders_read_visible on public.member_reminders;
create policy member_reminders_read_visible on public.member_reminders for select to anon, authenticated
using (visibility = 'public' or (auth.uid() is not null and member_user_id = auth.uid()) or public.has_role((select auth.uid()), 'admin'::public.app_role));
drop policy if exists member_reminders_admin_manage on public.member_reminders;
create policy member_reminders_admin_manage on public.member_reminders for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

drop policy if exists member_notifications_read_own on public.member_notifications;
create policy member_notifications_read_own on public.member_notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists member_notifications_update_own on public.member_notifications;
create policy member_notifications_update_own on public.member_notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists reminder_deliveries_admin_read on public.reminder_notification_deliveries;
create policy reminder_deliveries_admin_read on public.reminder_notification_deliveries for select to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));
drop policy if exists reminder_deliveries_admin_manage on public.reminder_notification_deliveries;
create policy reminder_deliveries_admin_manage on public.reminder_notification_deliveries for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select on public.member_reminders to anon, authenticated;
grant insert, update, delete on public.member_reminders to authenticated;
grant select, update on public.member_notifications to authenticated;
grant select, insert, update, delete on public.reminder_notification_deliveries to authenticated;
