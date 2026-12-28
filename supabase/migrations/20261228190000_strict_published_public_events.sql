-- The public feed now hands the status back with each event so the website can
-- drop anything an administrator did not explicitly publish, and the query
-- itself no longer treats a missing status as published.
drop function if exists public.get_public_events();

create function public.get_public_events()
returns table (id uuid, title text, schedule_text text, icon text, destination_url text, starts_at timestamptz, ends_at timestamptz, publication_status text)
language sql stable security definer set search_path = public, pg_temp
as $$
  with event_base as (
    select e.*, coalesce(e.event_timezone, 'Africa/Kampala') as tz,
      coalesce(e.occurrence_starts_at, e.starts_at) as occurrence_start,
      coalesce(e.occurrence_ends_at, e.ends_at) as occurrence_end
    from public.events e
    where e.destination_url is not null and e.publication_status = 'published'
  ),
  legacy as (
    select b.id, b.title, b.schedule_text, b.icon, b.destination_url, b.starts_at, b.ends_at, b.publication_status
    from event_base b where b.recurrence = 'none' and b.starts_at <= now() and b.ends_at > now()
  ),
  recurring_candidates as (
    select b.*, d::date as occurrence_date,
      (d::date + (b.occurrence_start at time zone b.tz)::time) at time zone b.tz as occurrence_start_for_day,
      x.exception_type, x.display_starts_at as exception_display_start, x.display_ends_at as exception_display_end
    from event_base b
    cross join lateral generate_series(greatest((now() at time zone b.tz)::date - 366, (b.occurrence_start at time zone b.tz)::date), (now() at time zone b.tz)::date + 366, interval '1 day') d
    left join public.event_occurrence_exceptions x on x.event_id = b.id and x.occurrence_date = d::date
    where b.recurrence <> 'none' and b.occurrence_start is not null and b.occurrence_end is not null
      and (b.recurrence_until is null or d::date <= b.recurrence_until)
      and coalesce(x.exception_type, '') <> 'cancelled'
  ),
  matched as (
    select c.*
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
  ),
  periodised as (
    select m.*,
      case
        when m.recurrence = 'monthly' then date_trunc('month', m.occurrence_date)::date::text
        when m.recurrence = 'yearly' then date_trunc('year', m.occurrence_date)::date::text
        when m.recurrence = 'daily' then m.occurrence_date::text
        else ((m.occurrence_date - (m.occurrence_start at time zone m.tz)::date) / 7)::text
      end as period_key
    from matched m
  ),
  period_anchor as (
    select distinct on (p.id, p.period_key) p.*
    from periodised p
    where coalesce(p.exception_type, '') <> 'override'
    order by p.id, p.period_key, p.occurrence_date
  ),
  windows as (
    select a.id, a.title, a.schedule_text, a.icon, a.destination_url, a.publication_status,
      a.occurrence_start_for_day + (a.starts_at - a.occurrence_start) as window_start,
      a.occurrence_start_for_day + (a.ends_at - a.occurrence_start) as window_end
    from period_anchor a
    union all
    select o.id, o.title, o.schedule_text, o.icon, o.destination_url, o.publication_status,
      o.exception_display_start, o.exception_display_end
    from periodised o
    where o.exception_type = 'override'
      and o.exception_display_start is not null and o.exception_display_end is not null
  ),
  current_window as (
    select distinct on (w.id) w.*
    from windows w
    where w.window_start <= now() and w.window_end > now()
    order by w.id, w.window_start
  )
  select l.id, l.title, l.schedule_text, l.icon, l.destination_url, l.starts_at, l.ends_at, l.publication_status
  from legacy l
  union all
  select c.id, c.title, c.schedule_text, c.icon, c.destination_url, c.window_start, c.window_end, c.publication_status
  from current_window c
  order by 6, 1;
$$;
grant execute on function public.get_public_events() to anon, authenticated;
notify pgrst, 'reload schema';
