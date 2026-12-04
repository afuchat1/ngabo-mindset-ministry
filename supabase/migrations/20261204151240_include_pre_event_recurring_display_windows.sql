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
    cross join lateral generate_series(greatest((now() at time zone b.tz)::date - 366, (b.occurrence_start at time zone b.tz)::date), (now() at time zone b.tz)::date + 366, interval '1 day') d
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
