-- Monthly finance summary email for administrators.
--
-- The summary itself is built by the application server from the shared ledger
-- (src/lib/finance-summary.ts) and delivered through Resend. This table records
-- every send so the same month is never emailed twice by accident: a unique
-- index allows only one open or successful send per month, while a failed send
-- can be retried.

create table public.finance_summary_sends (
  id uuid primary key default gen_random_uuid(),
  month date not null,
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  trigger_source text not null default 'manual' check (trigger_source in ('manual', 'automatic')),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  sent_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index finance_summary_sends_month_idx on public.finance_summary_sends (month desc, created_at desc);
create unique index finance_summary_sends_month_once_idx
  on public.finance_summary_sends (month)
  where status in ('sending', 'sent');

create trigger finance_summary_sends_touch_updated_at
  before update on public.finance_summary_sends
  for each row execute function public.touch_credentials_updated_at();

alter table public.finance_summary_sends enable row level security;

-- The summary email belongs to the administration.
create policy "Admins read finance summary sends"
on public.finance_summary_sends for select to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins record finance summary sends"
on public.finance_summary_sends for insert to authenticated
with check (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  and (sent_by is null or sent_by = (select auth.uid()))
);

create policy "Admins update finance summary sends"
on public.finance_summary_sends for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update on public.finance_summary_sends to authenticated;
