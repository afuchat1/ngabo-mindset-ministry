-- The new-member notice is now sent by the app's own server function, because the
-- Resend key lives in the app environment rather than the Supabase project secrets.
-- That server runs as the signed-in member, so the claim is scoped to auth.uid():
-- a member can only record or release their own notice, never anyone else's.
--
-- The uuid-argument version from 20261217140000 stays for the platform-email edge
-- function, which keeps its service-role-only claim.

create or replace function public.claim_member_join_notification()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  member_id uuid := auth.uid();
begin
  if member_id is null then
    return false;
  end if;
  insert into public.member_join_notifications (user_id)
  values (member_id)
  on conflict (user_id) do nothing;
  return found;
end;
$$;

revoke all on function public.claim_member_join_notification() from public, anon;
grant execute on function public.claim_member_join_notification() to authenticated;

create or replace function public.release_member_join_notification()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  member_id uuid := auth.uid();
begin
  if member_id is null then
    return;
  end if;
  delete from public.member_join_notifications where user_id = member_id;
end;
$$;

revoke all on function public.release_member_join_notification() from public, anon;
grant execute on function public.release_member_join_notification() to authenticated;
