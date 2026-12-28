-- Support activity is emailed to every team member who can answer it.
--
-- The member who opens a ticket cannot read the team's addresses, and the app
-- server only holds the publishable key, so the addresses stay behind the
-- service role: the platform-email edge function resolves them when it sends
-- the notice, exactly like the new-member notice does.

create or replace function public.support_notification_emails()
returns table (email text)
language sql
security definer
set search_path = public
as $$
  select lower(u.email)::text
  from public.user_roles r
  join auth.users u on u.id = r.user_id
  where r.role in ('admin', 'staff', 'support')
    and u.email is not null
    and u.email <> ''
  order by 1
$$;

revoke all on function public.support_notification_emails() from public, anon, authenticated;
grant execute on function public.support_notification_emails() to service_role;
