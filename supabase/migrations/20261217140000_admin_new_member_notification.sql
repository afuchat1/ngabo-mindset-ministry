-- Administrators are emailed once when a new member joins the platform.
--
-- The member who joins cannot read admin addresses, and a database trigger cannot
-- authenticate to the platform-email edge function, so the notification is claimed
-- by the edge function itself with the service role: the app only asks for it, the
-- function decides who receives it and records that it was sent.

create table if not exists public.member_join_notifications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  notified_at timestamptz not null default now()
);

alter table public.member_join_notifications enable row level security;

revoke all on public.member_join_notifications from anon, authenticated;

-- True only the first time it runs for a member, so repeated sign-ins send one email.
create or replace function public.claim_member_join_notification(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  with claimed as (
    insert into public.member_join_notifications (user_id)
    values (p_user_id)
    on conflict (user_id) do nothing
    returning 1
  )
  select exists (select 1 from claimed)
$$;

revoke all on function public.claim_member_join_notification(uuid) from public, anon, authenticated;
grant execute on function public.claim_member_join_notification(uuid) to service_role;

-- Recipients of the join notification: the administrators' account emails.
create or replace function public.admin_notification_emails()
returns table (email text)
language sql
security definer
set search_path = public
as $$
  select lower(u.email)::text
  from public.user_roles r
  join auth.users u on u.id = r.user_id
  where r.role = 'admin'
    and u.email is not null
    and u.email <> ''
  order by 1
$$;

revoke all on function public.admin_notification_emails() from public, anon, authenticated;
grant execute on function public.admin_notification_emails() to service_role;
