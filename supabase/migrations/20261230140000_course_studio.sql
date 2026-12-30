-- Course studio: a course carries a banner, one lesson format (text notes, an
-- audio lesson or a video lesson), the media link for that format and rich
-- lesson notes written in the editor. Administrators can also share a course
-- outside the platform through a tokenised link, the same way letters are
-- shared.

alter table public.courses
  add column banner_url text check (banner_url is null or banner_url ~* '^https://'),
  add column content_format text not null default 'text'
    check (content_format in ('text', 'audio', 'video')),
  add column audio_url text check (audio_url is null or audio_url ~* '^https://'),
  add column video_url text check (video_url is null or video_url ~* '^https://'),
  add column body_html text not null default ''
    check (char_length(body_html) <= 40000);

create table public.course_shares (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  token text not null unique check (char_length(token) between 20 and 64),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index course_shares_course_idx
  on public.course_shares (course_id) where revoked_at is null;

alter table public.course_shares enable row level security;

create policy "Admins read course shares"
on public.course_shares for select to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins add course shares"
on public.course_shares for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins update course shares"
on public.course_shares for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins delete course shares"
on public.course_shares for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update, delete on public.course_shares to authenticated;

-- Resolves one shared course from its token. Security definer so a recipient
-- without an account can read it; the exact token is the only way in, and a
-- course that has been archived or a share that has been withdrawn returns
-- nothing.
create or replace function public.shared_course(_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.courses;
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

  return jsonb_build_object(
    'title', v_course.title,
    'description', v_course.description,
    'banner_url', v_course.banner_url,
    'content_format', v_course.content_format,
    'audio_url', v_course.audio_url,
    'video_url', v_course.video_url,
    'body_html', v_course.body_html,
    'price', v_course.price,
    'currency', v_course.currency,
    'created_at', v_course.created_at
  );
end;
$$;

revoke all on function public.shared_course(text) from public;
grant execute on function public.shared_course(text) to anon, authenticated;
