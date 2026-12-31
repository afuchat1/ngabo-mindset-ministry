-- Course access follows enrollment: a course is readable only by an approved
-- member who has joined it (or an administrator). Courses also gain a member
-- comment thread, and quizzes can link reusable questions from a question bank.

-- ---------------------------------------------------------------------------
-- Course access
-- ---------------------------------------------------------------------------

create or replace function public.member_has_course_access(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin'::public.app_role)
      or (
        public.member_has_approved_access()
        and exists (
          select 1
          from public.course_enrollments e
          join public.courses c on c.id = e.course_id
          where e.course_id = p_course_id
            and e.user_id = auth.uid()
            and c.is_active
        )
      )
$$;

revoke all on function public.member_has_course_access(uuid) from public, anon;
grant execute on function public.member_has_course_access(uuid) to authenticated;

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

-- Course titles for member records (reports and certificates) without exposing
-- lesson content.
create or replace function public.member_course_titles()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title) order by created_at desc), '[]'::jsonb)
  from public.courses;
$$;

revoke all on function public.member_course_titles() from public, anon;
grant execute on function public.member_course_titles() to authenticated;

drop policy if exists courses_read on public.courses;
create policy courses_read on public.courses for select to authenticated
using (public.member_has_course_access(id));

drop policy if exists quizzes_read on public.quizzes;
create policy quizzes_read on public.quizzes for select to authenticated
using (public.member_has_course_access(course_id));

create or replace function public.member_quiz_questions(p_quiz_id uuid)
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

  select jsonb_build_object(
    'id', q.id,
    'title', q.title,
    'description', q.description,
    'course_id', q.course_id,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'prompt', x.prompt,
        'choices', x.choices,
        'position', x.position
      ) order by x.position, x.id)
      from public.quiz_questions x where x.quiz_id = q.id
    ), '[]'::jsonb)
  )
  into result
  from public.quizzes q
  join public.courses c on c.id = q.course_id
  where q.id = p_quiz_id
    and q.is_active
    and c.is_active
    and exists (
      select 1 from public.course_enrollments e
      where e.course_id = c.id and e.user_id = auth.uid()
    );

  if result is null then
    raise exception 'Quiz unavailable';
  end if;
  return result;
end;
$$;

-- A shared course link reveals the course details, but the lesson itself only
-- opens for a signed-in approved member who has joined the course.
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
    'video_url', case when v_can_read then v_course.video_url else null end,
    'body_html', case when v_can_read then v_course.body_html else '' end
  );
end;
$$;

revoke all on function public.shared_course(text) from public;
grant execute on function public.shared_course(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Course comments
-- ---------------------------------------------------------------------------

create table if not exists public.course_comments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists course_comments_course_idx
  on public.course_comments (course_id, created_at);

alter table public.course_comments enable row level security;

drop policy if exists "Course comments readable by enrolled members" on public.course_comments;
create policy "Course comments readable by enrolled members"
on public.course_comments for select to authenticated
using (public.member_has_course_access(course_id));

drop policy if exists "Enrolled members add course comments" on public.course_comments;
create policy "Enrolled members add course comments"
on public.course_comments for insert to authenticated
with check (user_id = (select auth.uid()) and public.member_has_course_access(course_id));

drop policy if exists "Authors and admins delete course comments" on public.course_comments;
create policy "Authors and admins delete course comments"
on public.course_comments for delete to authenticated
using (user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, delete on public.course_comments to authenticated;

create or replace function public.member_course_comments(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if not public.member_has_course_access(p_course_id) then
    raise exception 'Join this course to read its comments.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'course_id', c.course_id,
    'user_id', c.user_id,
    'author_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Member'),
    'body', c.body,
    'created_at', c.created_at,
    'can_delete', (c.user_id = auth.uid()) or public.has_role(auth.uid(), 'admin'::public.app_role)
  ) order by c.created_at asc), '[]'::jsonb)
  into result
  from public.course_comments c
  left join public.member_profiles p on p.user_id = c.user_id
  where c.course_id = p_course_id;

  return result;
end;
$$;

revoke all on function public.member_course_comments(uuid) from public, anon;
grant execute on function public.member_course_comments(uuid) to authenticated;

create or replace function public.member_add_course_comment(p_course_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_comment public.course_comments;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.member_has_course_access(p_course_id) then
    raise exception 'Join this course before commenting.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then
    raise exception 'Comment must be between 1 and 2000 characters';
  end if;

  insert into public.course_comments(course_id, user_id, body)
  values (p_course_id, auth.uid(), btrim(p_body))
  returning * into v_comment;

  select coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Member')
  into v_name
  from public.member_profiles p
  where p.user_id = auth.uid();

  return jsonb_build_object(
    'id', v_comment.id,
    'course_id', v_comment.course_id,
    'user_id', v_comment.user_id,
    'author_name', coalesce(v_name, 'Member'),
    'body', v_comment.body,
    'created_at', v_comment.created_at,
    'can_delete', true
  );
end;
$$;

revoke all on function public.member_add_course_comment(uuid, text) from public, anon;
grant execute on function public.member_add_course_comment(uuid, text) to authenticated;

create or replace function public.member_delete_course_comment(p_comment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_comment public.course_comments;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_comment from public.course_comments where id = p_comment_id;
  if v_comment.id is null then
    raise exception 'Comment not found';
  end if;
  if v_comment.user_id <> auth.uid()
     and not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Not allowed to delete this comment' using errcode = '42501';
  end if;

  delete from public.course_comments where id = p_comment_id;
  return true;
end;
$$;

revoke all on function public.member_delete_course_comment(uuid) from public, anon;
grant execute on function public.member_delete_course_comment(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reusable quiz questions and linking them into quizzes
-- ---------------------------------------------------------------------------

create table if not exists public.quiz_question_bank (
  id uuid primary key default gen_random_uuid(),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  choices jsonb not null check (
    jsonb_typeof(choices) = 'array'
    and jsonb_array_length(choices) between 2 and 8
  ),
  correct_index smallint not null check (
    correct_index >= 0 and correct_index < jsonb_array_length(choices)
  ),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.quiz_question_bank enable row level security;

drop policy if exists "Admins manage quiz question bank" on public.quiz_question_bank;
create policy "Admins manage quiz question bank"
on public.quiz_question_bank for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update, delete on public.quiz_question_bank to authenticated;

alter table public.quiz_questions
  add column if not exists bank_question_id uuid references public.quiz_question_bank(id) on delete set null;

create or replace function public.admin_save_quiz(
  p_id uuid,
  p_course_id uuid,
  p_title text,
  p_description text,
  p_is_active boolean,
  p_questions jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  quiz uuid;
  item jsonb;
  pos integer = 0;
  v_bank uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admin required';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 100 then
    raise exception 'Invalid questions';
  end if;

  if p_id is null then
    insert into public.quizzes(course_id, title, description, is_active)
    values (p_course_id, trim(p_title), trim(p_description), p_is_active)
    returning id into quiz;
  else
    update public.quizzes
    set course_id = p_course_id,
        title = trim(p_title),
        description = trim(p_description),
        is_active = p_is_active
    where id = p_id
    returning id into quiz;
    if not found then
      raise exception 'Quiz not found';
    end if;
  end if;

  delete from public.quiz_questions where quiz_id = quiz;
  for item in select value from jsonb_array_elements(p_questions) loop
    v_bank := nullif(item->>'bank_question_id', '')::uuid;
    if v_bank is not null and not exists (select 1 from public.quiz_question_bank where id = v_bank) then
      v_bank := null;
    end if;
    insert into public.quiz_questions(quiz_id, prompt, choices, correct_index, position, bank_question_id)
    values (quiz, item->>'prompt', item->'choices', (item->>'correct_index')::smallint, pos, v_bank);
    pos = pos + 1;
  end loop;

  return quiz;
end;
$$;
