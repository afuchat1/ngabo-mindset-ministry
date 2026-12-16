-- Account status emails are sent from the database so that every pending -> approved
-- or pending -> rejected transition is announced, whether it comes from the
-- administrator dashboard or a direct SQL update.
--
-- The trigger posts to the existing `platform-email` edge function through pg_net,
-- so the Resend credentials stay in that function's Supabase project secrets and the
-- application never needs a second copy of them.
--
-- Also adds the administrator's rejection reason, which is included in the decline
-- email and shown to the member on their registration status page.

create extension if not exists pg_net;

alter table public.member_approvals
  add column if not exists rejection_reason text,
  add column if not exists notification_status text,
  add column if not exists notification_error text,
  add column if not exists notification_request_id bigint,
  add column if not exists notified_at timestamptz;

alter table public.member_approvals
  drop constraint if exists member_approvals_rejection_reason_check;

alter table public.member_approvals
  add constraint member_approvals_rejection_reason_check
  check (rejection_reason is null or char_length(btrim(rejection_reason)) between 1 and 500);

-- Queues the account status email whenever an administrator approves or declines.
create or replace function public.notify_member_approval_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, net
as $$
declare
  v_profile record;
  v_subject text;
  v_message text;
  v_reason text;
  v_request_id bigint;
begin
  -- Only announce real transitions into a reviewed state.
  if new.status = old.status or new.status not in ('approved', 'rejected') then
    return new;
  end if;

  select first_name, email into v_profile
  from public.member_profiles
  where user_id = new.user_id;

  if coalesce(btrim(v_profile.email), '') = '' then
    update public.member_approvals
    set notification_status = 'failed',
        notification_error = 'recipient_not_found',
        notified_at = now()
    where id = new.id;
    return new;
  end if;

  v_reason := nullif(btrim(new.rejection_reason), '');

  if new.status = 'approved' then
    v_subject := 'Your NGABO account is approved';
    v_message := format(
      'Hello %s,'
      || E'\n\nYour email is verified and your NGABO member account has been approved. '
      || 'Sign in to access your dashboard, courses, quizzes, and support.',
      coalesce(nullif(btrim(v_profile.first_name), ''), 'there')
    );
  else
    v_subject := 'Your NGABO account update';
    v_message := format(
      'Hello %s,'
      || E'\n\nYour NGABO member account request was not approved.%s'
      || E'\n\nPlease contact NGABO support if you need help or more information.',
      coalesce(nullif(btrim(v_profile.first_name), ''), 'there'),
      case when v_reason is null then '' else format(E'\n\nReason: %s', v_reason) end
    );
  end if;

  begin
    select net.http_post(
      url := 'https://iethyrkvhonpzzhsieay.supabase.co/functions/v1/platform-email',
      body := jsonb_build_object(
        'kind', 'member',
        'to', v_profile.email,
        'subject', v_subject,
        'message', v_message
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        -- The publishable key is a public value (it ships in the browser client);
        -- the function itself keeps the Resend credentials.
        'apikey', 'sb_publishable_QMsSgNPwlUmc80UaoNkTXQ_ofG4aYDl',
        'Authorization', 'Bearer sb_publishable_QMsSgNPwlUmc80UaoNkTXQ_ofG4aYDl'
      )
    ) into v_request_id;
  exception when others then
    -- A mail failure must never roll back the administrator's decision.
    update public.member_approvals
    set notification_status = 'failed',
        notification_error = left(sqlerrm, 500),
        notified_at = now()
    where id = new.id;
    return new;
  end;

  update public.member_approvals
  set notification_status = 'queued',
      notification_error = null,
      notification_request_id = v_request_id,
      notified_at = now()
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists member_approvals_notify_email on public.member_approvals;

create trigger member_approvals_notify_email
after update of status on public.member_approvals
for each row execute function public.notify_member_approval_change();

-- Reads the email function's answer back from pg_net and stores the outcome, so the
-- administrator dashboard can report whether the member was actually emailed.
create or replace function public.member_approval_email_result(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, net
as $$
declare
  v_row record;
  v_response record;
  v_payload jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrator access required';
  end if;

  select notification_status, notification_request_id into v_row
  from public.member_approvals
  where user_id = p_user_id;

  if v_row.notification_request_id is null then
    return jsonb_build_object('status', coalesce(v_row.notification_status, 'none'));
  end if;

  select status_code, content, error_msg into v_response
  from net._http_response
  where id = v_row.notification_request_id;

  if not found then
    return jsonb_build_object('status', coalesce(v_row.notification_status, 'queued'));
  end if;

  if v_response.status_code = 200 then
    begin
      v_payload := coalesce(nullif(btrim(v_response.content), ''), '{}')::jsonb;
    exception when others then
      v_payload := '{}'::jsonb;
    end;

    if coalesce((v_payload ->> 'sent')::boolean, false) then
      update public.member_approvals
      set notification_status = 'sent', notification_error = null
      where user_id = p_user_id;
      return jsonb_build_object('status', 'sent');
    end if;

    update public.member_approvals
    set notification_status = 'failed',
        notification_error = coalesce(v_payload ->> 'reason', 'provider_rejected')
    where user_id = p_user_id;
    return jsonb_build_object('status', 'failed', 'reason', coalesce(v_payload ->> 'reason', 'provider_rejected'));
  end if;

  update public.member_approvals
  set notification_status = 'failed',
      notification_error = coalesce(v_response.error_msg, 'http_' || v_response.status_code)
  where user_id = p_user_id;
  return jsonb_build_object('status', 'failed', 'reason', coalesce(v_response.error_msg, 'provider_rejected'));
end;
$$;

revoke all on function public.member_approval_email_result(uuid) from public;
grant execute on function public.member_approval_email_result(uuid) to authenticated;
