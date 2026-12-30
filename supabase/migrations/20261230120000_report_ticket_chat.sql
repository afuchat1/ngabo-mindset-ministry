-- Report tickets become conversations: the report is the opening message, and
-- the member and the NGABO team answer each other in the same thread.

create table public.course_report_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.course_reports(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_role text not null check (author_role in ('admin', 'member')),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index course_report_messages_report_created_idx
  on public.course_report_messages (report_id, created_at);

alter table public.course_report_messages enable row level security;

-- Members read the thread of their own tickets; administrators read every thread.
create policy "Members and admins read report ticket messages"
on public.course_report_messages for select to authenticated
using (
  exists (
    select 1
    from public.course_reports report
    where report.id = report_id
      and (
        report.user_id = (select auth.uid())
        or public.has_role((select auth.uid()), 'admin'::public.app_role)
      )
  )
);

-- A member answers only their own ticket, and only as themselves.
create policy "Members answer their own report tickets"
on public.course_report_messages for insert to authenticated
with check (
  author_role = 'member'
  and author_id = (select auth.uid())
  and exists (
    select 1
    from public.course_reports report
    where report.id = report_id
      and report.user_id = (select auth.uid())
  )
);

create policy "Admins answer report tickets"
on public.course_report_messages for insert to authenticated
with check (
  author_role = 'admin'
  and author_id = (select auth.uid())
  and public.has_role((select auth.uid()), 'admin'::public.app_role)
);

grant select, insert on public.course_report_messages to authenticated;
