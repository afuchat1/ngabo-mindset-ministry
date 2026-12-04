alter table public.member_reminders drop constraint if exists member_reminders_member_user_id_fkey;
alter table public.member_reminders add constraint member_reminders_member_user_id_fkey foreign key (member_user_id) references public.member_profiles(user_id) on delete cascade;
alter table public.member_reminders drop constraint if exists member_reminders_custom_days_check;
alter table public.member_reminders add constraint member_reminders_custom_days_check check (recurrence <> 'custom' or cardinality(recurrence_days) > 0);
alter table public.events drop constraint if exists events_custom_days_check;
alter table public.events add constraint events_custom_days_check check (recurrence <> 'custom' or cardinality(recurrence_days) > 0);
create or replace function public.set_member_reminder_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp
as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists set_member_reminder_updated_at on public.member_reminders;
create trigger set_member_reminder_updated_at before update on public.member_reminders for each row execute function public.set_member_reminder_updated_at();
create or replace function public.process_member_reminder_notifications()
returns integer language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  local_today date := (now() at time zone 'Africa/Kampala')::date;
  reminder_row record; v_occurrence_date date; warning text; recipient record;
  delivery_id uuid; v_notification_id uuid; created_count integer := 0;
begin
  for reminder_row in select r.* from public.member_reminders r where r.status = 'active' and (r.recurrence_until is null or r.recurrence_until >= local_today)
  loop
    for v_occurrence_date in
      select d::date from generate_series(local_today, local_today + 30, interval '1 day') d
      where
        (reminder_row.recurrence = 'none' and d::date = reminder_row.reminder_date)
        or (reminder_row.recurrence = 'daily' and d::date >= reminder_row.reminder_date and mod(d::date - reminder_row.reminder_date, reminder_row.recurrence_interval) = 0)
        or (reminder_row.recurrence = 'weekly' and d::date >= reminder_row.reminder_date and mod(floor(((d::date - reminder_row.reminder_date)::numeric / 7))::integer, reminder_row.recurrence_interval) = 0 and (case when cardinality(reminder_row.recurrence_days) > 0 then extract(dow from d)::smallint = any(reminder_row.recurrence_days) else extract(dow from d)::smallint = extract(dow from reminder_row.reminder_date)::smallint end))
        or (reminder_row.recurrence = 'monthly' and d::date >= reminder_row.reminder_date and mod((extract(year from d)::integer * 12 + extract(month from d)::integer) - (extract(year from reminder_row.reminder_date)::integer * 12 + extract(month from reminder_row.reminder_date)::integer), reminder_row.recurrence_interval) = 0 and extract(day from d) = least(extract(day from reminder_row.reminder_date), extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))))
        or (reminder_row.recurrence = 'yearly' and d::date >= reminder_row.reminder_date and mod(extract(year from d)::integer - extract(year from reminder_row.reminder_date)::integer, reminder_row.recurrence_interval) = 0 and extract(month from d) = extract(month from reminder_row.reminder_date) and extract(day from d) = least(extract(day from reminder_row.reminder_date), extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))))
        or (reminder_row.recurrence = 'custom' and d::date >= reminder_row.reminder_date and mod(floor(((d::date - reminder_row.reminder_date)::numeric / 7))::integer, reminder_row.recurrence_interval) = 0 and extract(dow from d)::smallint = any(reminder_row.recurrence_days))
    loop
      warning := case when v_occurrence_date = local_today then 'event_day' when v_occurrence_date = local_today + 1 then 'day' when v_occurrence_date = local_today + 7 then 'week' when v_occurrence_date = local_today + 30 then 'month' else null end;
      if warning is null then continue; end if;
      for recipient in
        select distinct u.user_id from (
          select reminder_row.member_user_id as user_id where reminder_row.visibility = 'member' and reminder_row.member_user_id is not null
          union all select mp.user_id from public.member_profiles mp where reminder_row.visibility = 'public' and reminder_row.notify_all_members and mp.approval_status = 'approved'
          union all select ur.user_id from public.user_roles ur where ur.role = 'admin'
        ) u where u.user_id is not null
      loop
        delivery_id := null;
        insert into public.reminder_notification_deliveries (reminder_id, recipient_user_id, occurrence_date, warning_level)
        values (reminder_row.id, recipient.user_id, v_occurrence_date, warning)
        on conflict do nothing returning id into delivery_id;
        if delivery_id is not null then
          insert into public.member_notifications (user_id, notification_type, title, body, entity_type, entity_id)
          values (recipient.user_id, 'member_reminder', reminder_row.title,
            case warning when 'month' then 'Coming up in about one month.' when 'week' then 'Coming up in one week.' when 'day' then 'Coming up tomorrow.' else 'This reminder is today.' end ||
            case when reminder_row.description <> '' then ' ' || reminder_row.description else '' end,
            'member_reminder', reminder_row.id) returning id into v_notification_id;
          update public.reminder_notification_deliveries d set notification_id = v_notification_id where d.id = delivery_id;
          created_count := created_count + 1;
        end if;
      end loop;
    end loop;
  end loop;
  return created_count;
end;
$$;
revoke all on function public.process_member_reminder_notifications() from public, anon, authenticated;
grant execute on function public.process_member_reminder_notifications() to service_role;
