create or replace function public.get_public_events()
returns table (id uuid, title text, schedule_text text, icon text, destination_url text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public, pg_temp
as $$
  with event_base as (
    select e.*, coalesce(e.event_timezone, 'Africa/Kampala') as tz,
      coalesce(e.occurrence_starts_at, e.starts_at) as occurrence_start,
      coalesce(e.occurrence_ends_at, e.ends_at) as occurrence_end
    from public.events e
    where e.destination_url is not null and coalesce(e.publication_status, 'published') = 'published'
  ),
  legacy as (
    select b.id, b.title, b.schedule_text, b.icon, b.destination_url, b.starts_at, b.ends_at
    from event_base b where b.recurrence = 'none' and b.starts_at <= now() and b.ends_at > now()
  ),
  recurring_candidates as (
    select b.*, d::date as occurrence_date,
      (d::date + (b.occurrence_start at time zone b.tz)::time) at time zone b.tz as occurrence_start_for_day
    from event_base b
    cross join lateral generate_series(greatest((now() at time zone b.tz)::date - 366, (b.occurrence_start at time zone b.tz)::date), (now() at time zone b.tz)::date, interval '1 day') d
    where b.recurrence <> 'none' and b.occurrence_start is not null and b.occurrence_end is not null
      and (b.recurrence_until is null or d::date <= b.recurrence_until)
  ),
  matched as (
    select c.*, c.occurrence_start_for_day + (c.starts_at - c.occurrence_start) as display_start,
      c.occurrence_start_for_day + (c.ends_at - c.occurrence_start) as display_end
    from recurring_candidates c
    where
      (c.recurrence = 'daily' and mod(c.occurrence_date - (c.occurrence_start at time zone c.tz)::date, c.recurrence_interval) = 0)
      or (c.recurrence = 'weekly' and mod(floor((c.occurrence_date - (c.occurrence_start at time zone c.tz)::date)::numeric / 7)::integer, c.recurrence_interval) = 0
        and (case when cardinality(c.recurrence_days) > 0 then extract(dow from c.occurrence_date)::smallint = any(c.recurrence_days) else extract(dow from c.occurrence_date) = extract(dow from (c.occurrence_start at time zone c.tz)) end))
      or (c.recurrence = 'monthly' and mod((extract(year from c.occurrence_date)::integer * 12 + extract(month from c.occurrence_date)::integer) -
        (extract(year from (c.occurrence_start at time zone c.tz))::integer * 12 + extract(month from (c.occurrence_start at time zone c.tz))::integer), c.recurrence_interval) = 0
        and extract(day from c.occurrence_date) = least(extract(day from (c.occurrence_start at time zone c.tz)), extract(day from (date_trunc('month', c.occurrence_date) + interval '1 month - 1 day'))))
      or (c.recurrence = 'yearly' and mod(extract(year from c.occurrence_date)::integer - extract(year from (c.occurrence_start at time zone c.tz))::integer, c.recurrence_interval) = 0
        and extract(month from c.occurrence_date) = extract(month from (c.occurrence_start at time zone c.tz))
        and extract(day from c.occurrence_date) = least(extract(day from (c.occurrence_start at time zone c.tz)), extract(day from (date_trunc('month', c.occurrence_date) + interval '1 month - 1 day'))))
      or (c.recurrence = 'custom' and mod(floor((c.occurrence_date - (c.occurrence_start at time zone c.tz)::date)::numeric / 7)::integer, c.recurrence_interval) = 0
        and extract(dow from c.occurrence_date)::smallint = any(c.recurrence_days))
  )
  select * from legacy
  union all
  select m.id, m.title, m.schedule_text, m.icon, m.destination_url, m.display_start, m.display_end
  from matched m where m.display_start <= now() and m.display_end > now()
  order by 6, 1;
$$;
grant execute on function public.get_public_events() to anon, authenticated;
create or replace function public.process_member_reminder_notifications()
returns integer language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  local_today date := (now() at time zone 'Africa/Kampala')::date;
  reminder_row record;
  occurrence_date date;
  warning text;
  recipient record;
  delivery_id uuid;
  notification_id uuid;
  created_count integer := 0;
begin
  for reminder_row in select r.* from public.member_reminders r
    where r.status = 'active' and (r.recurrence_until is null or r.recurrence_until >= local_today)
  loop
    for occurrence_date in
      select d::date from generate_series(local_today, local_today + 30, interval '1 day') d
      where
        (reminder_row.recurrence = 'none' and d::date = reminder_row.reminder_date)
        or (reminder_row.recurrence = 'daily' and d::date >= reminder_row.reminder_date and mod(d::date - reminder_row.reminder_date, reminder_row.recurrence_interval) = 0)
        or (reminder_row.recurrence = 'weekly' and d::date >= reminder_row.reminder_date and mod(floor(((d::date - reminder_row.reminder_date)::numeric / 7))::integer, reminder_row.recurrence_interval) = 0 and extract(dow from d)::smallint = extract(dow from reminder_row.reminder_date)::smallint)
        or (reminder_row.recurrence = 'monthly' and d::date >= reminder_row.reminder_date and mod((extract(year from d)::integer * 12 + extract(month from d)::integer) - (extract(year from reminder_row.reminder_date)::integer * 12 + extract(month from reminder_row.reminder_date)::integer), reminder_row.recurrence_interval) = 0 and extract(day from d) = least(extract(day from reminder_row.reminder_date), extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))))
        or (reminder_row.recurrence = 'yearly' and d::date >= reminder_row.reminder_date and mod(extract(year from d)::integer - extract(year from reminder_row.reminder_date)::integer, reminder_row.recurrence_interval) = 0 and extract(month from d) = extract(month from reminder_row.reminder_date) and extract(day from d) = least(extract(day from reminder_row.reminder_date), extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))))
        or (reminder_row.recurrence = 'custom' and d::date >= reminder_row.reminder_date and mod(floor(((d::date - reminder_row.reminder_date)::numeric / 7))::integer, reminder_row.recurrence_interval) = 0 and extract(dow from d)::smallint = any(reminder_row.recurrence_days))
    loop
      warning := case when occurrence_date = local_today then 'event_day' when occurrence_date = local_today + 1 then 'day' when occurrence_date = local_today + 7 then 'week' when occurrence_date = local_today + 30 then 'month' else null end;
      if warning is null then continue; end if;
      for recipient in
        select distinct u.user_id from (
          select reminder_row.member_user_id as user_id where reminder_row.visibility = 'member' and reminder_row.member_user_id is not null
          union all
          select mp.user_id from public.member_profiles mp where reminder_row.visibility = 'public' and reminder_row.notify_all_members and mp.approval_status = 'approved'
          union all
          select ur.user_id from public.user_roles ur where ur.role = 'admin'
        ) u where u.user_id is not null
      loop
        delivery_id := null;
        insert into public.reminder_notification_deliveries (reminder_id, recipient_user_id, occurrence_date, warning_level)
        values (reminder_row.id, recipient.user_id, occurrence_date, warning)
        on conflict (reminder_id, recipient_user_id, occurrence_date, warning_level) do nothing returning id into delivery_id;
        if delivery_id is not null then
          insert into public.member_notifications (user_id, notification_type, title, body, entity_type, entity_id)
          values (recipient.user_id, 'member_reminder', reminder_row.title,
            case warning when 'month' then 'Coming up in about one month.' when 'week' then 'Coming up in one week.' when 'day' then 'Coming up tomorrow.' else 'This reminder is today.' end ||
            case when reminder_row.description <> '' then ' ' || reminder_row.description else '' end,
            'member_reminder', reminder_row.id) returning id into notification_id;
          update public.reminder_notification_deliveries d set notification_id = notification_id where d.id = delivery_id;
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
