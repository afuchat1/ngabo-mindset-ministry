-- Audio lessons can come from a pasted HTTPS link or from the MMRadio UG
-- stream. Only the station name is stored; the stream address stays on the
-- server and is served through /api/radio-stream.

alter table public.courses
  add column if not exists audio_station text;

alter table public.courses
  drop constraint if exists courses_audio_station_check;

alter table public.courses
  add constraint courses_audio_station_check
  check (audio_station is null or audio_station in ('english', 'luganda'));

-- The member catalogue: metadata for every active course, but lesson content
-- only for courses the member has joined.
create or replace function public.member_course_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if not public.member_has_approved_access() then
    raise exception 'Approved access required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'title', c.title,
    'description', c.description,
    'banner_url', c.banner_url,
    'content_format', c.content_format,
    'price', c.price,
    'currency', c.currency,
    'is_active', c.is_active,
    'created_at', c.created_at,
    'updated_at', c.updated_at,
    'enrolled', e.enrolled,
    'audio_url', case when e.enrolled then c.audio_url else null end,
    'audio_station', case when e.enrolled then c.audio_station else null end,
    'video_url', case when e.enrolled then c.video_url else null end,
    'body_html', case when e.enrolled then c.body_html else '' end
  ) order by c.created_at desc), '[]'::jsonb)
  into result
  from public.courses c
  cross join lateral (
    select exists (
      select 1 from public.course_enrollments ce
      where ce.course_id = c.id and ce.user_id = auth.uid()
    ) as enrolled
  ) e
  where c.is_active;

  return result;
end;
$$;

revoke all on function public.member_course_catalogue() from public, anon;
grant execute on function public.member_course_catalogue() to authenticated;

create or replace function public.shared_course(_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.courses;
  v_can_read boolean;
begin
  if _token is null or char_length(_token) < 20 then
    return null;
  end if;

  select c.* into v_course
  from public.course_shares s
  join public.courses c on c.id = s.course_id
  where s.token = _token and s.revoked_at is null and c.is_active
  limit 1;

  if v_course.id is null then
    return null;
  end if;

  v_can_read := public.member_has_course_access(v_course.id);

  return jsonb_build_object(
    'id', v_course.id,
    'title', v_course.title,
    'description', v_course.description,
    'banner_url', v_course.banner_url,
    'content_format', v_course.content_format,
    'price', v_course.price,
    'currency', v_course.currency,
    'created_at', v_course.created_at,
    'can_read', v_can_read,
    'audio_url', case when v_can_read then v_course.audio_url else null end,
    'audio_station', case when v_can_read then v_course.audio_station else null end,
    'video_url', case when v_can_read then v_course.video_url else null end,
    'body_html', case when v_can_read then v_course.body_html else '' end
  );
end;
$$;

revoke all on function public.shared_course(text) from public;
grant execute on function public.shared_course(text) to anon, authenticated;
