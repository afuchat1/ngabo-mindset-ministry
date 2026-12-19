-- Performance reports, course certificates and platform newsletters.
-- Administrators author reports and certificates for a member who completed a
-- course, and write newsletters that every approved member can read. Members can
-- only read the records addressed to them.

create table public.course_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 600),
  body text not null default '' check (char_length(body) <= 20000),
  performance text not null default '' check (char_length(performance) <= 60),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.certificate_number_seq;

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  certificate_number text not null unique default (
    'NGABO-' || to_char(now(), 'YYYY') || '-'
    || lpad(nextval('public.certificate_number_seq')::text, 4, '0')
  ),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 1 and 160),
  course_title text not null check (char_length(btrim(course_title)) between 1 and 160),
  achievement text not null default '' check (char_length(achievement) <= 120),
  issued_on date not null default ((now() at time zone 'Africa/Kampala')::date),
  issued_by uuid references auth.users(id) on delete set null,
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.newsletters (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(btrim(subject)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 40000),
  status text not null default 'draft' check (status in ('draft', 'sent')),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index course_reports_user_created_idx on public.course_reports (user_id, created_at desc);
create index certificates_user_issued_idx on public.certificates (user_id, issued_on desc);
create index newsletters_status_sent_idx on public.newsletters (status, sent_at desc);

create or replace function public.touch_credentials_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger course_reports_touch_updated_at
  before update on public.course_reports
  for each row execute function public.touch_credentials_updated_at();

create trigger certificates_touch_updated_at
  before update on public.certificates
  for each row execute function public.touch_credentials_updated_at();

create trigger newsletters_touch_updated_at
  before update on public.newsletters
  for each row execute function public.touch_credentials_updated_at();

alter table public.course_reports enable row level security;
alter table public.certificates enable row level security;
alter table public.newsletters enable row level security;

-- Members read only what is addressed to them; administrators read everything.
create policy "Members and admins read course reports"
on public.course_reports for select to authenticated
using (
  user_id = (select auth.uid())
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
);

create policy "Admins add course reports"
on public.course_reports for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins update course reports"
on public.course_reports for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins delete course reports"
on public.course_reports for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Members and admins read certificates"
on public.certificates for select to authenticated
using (
  user_id = (select auth.uid())
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
);

create policy "Admins add certificates"
on public.certificates for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins update certificates"
on public.certificates for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins delete certificates"
on public.certificates for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

-- A newsletter is visible to members once it has been sent.
create policy "Members and admins read newsletters"
on public.newsletters for select to authenticated
using (
  status = 'sent'
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
);

create policy "Admins add newsletters"
on public.newsletters for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins update newsletters"
on public.newsletters for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins delete newsletters"
on public.newsletters for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update, delete on public.course_reports to authenticated;
grant select, insert, update, delete on public.certificates to authenticated;
grant select, insert, update, delete on public.newsletters to authenticated;
grant usage on sequence public.certificate_number_seq to authenticated;
