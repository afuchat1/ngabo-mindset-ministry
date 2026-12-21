-- Shared finance tracker for the NGABO team.
-- Administrators, staff and support record income and expenses with a category
-- and a note on where the money came from, and every team member reads the same
-- ledger. Editing stays with administrators and the person who recorded the
-- entry; deleting stays with administrators.

create table public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('income', 'expense')),
  category text not null check (char_length(btrim(category)) between 1 and 80),
  source text not null default '' check (char_length(source) <= 160),
  amount numeric(14, 2) not null check (amount > 0),
  occurred_on date not null default ((now() at time zone 'Africa/Kampala')::date),
  note text not null default '' check (char_length(note) <= 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null default '' check (char_length(created_by_name) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index finance_entries_occurred_idx on public.finance_entries (occurred_on desc, created_at desc);
create index finance_entries_kind_occurred_idx on public.finance_entries (kind, occurred_on desc);

create trigger finance_entries_touch_updated_at
  before update on public.finance_entries
  for each row execute function public.touch_credentials_updated_at();

alter table public.finance_entries enable row level security;

-- Every team member reads the whole ledger.
create policy "Team reads finance entries"
on public.finance_entries for select to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'staff'::public.app_role)
  or public.has_role((select auth.uid()), 'support'::public.app_role)
);

-- Team members record entries as themselves.
create policy "Team adds finance entries"
on public.finance_entries for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    or public.has_role((select auth.uid()), 'staff'::public.app_role)
    or public.has_role((select auth.uid()), 'support'::public.app_role)
  )
);

-- Administrators correct any entry; everyone else corrects only their own.
create policy "Admins and authors edit finance entries"
on public.finance_entries for update to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or created_by = (select auth.uid())
)
with check (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or created_by = (select auth.uid())
);

-- Removing money records stays with administrators.
create policy "Admins delete finance entries"
on public.finance_entries for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update, delete on public.finance_entries to authenticated;
