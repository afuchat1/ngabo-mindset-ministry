-- One shared savings goal for the ministry wallet.
-- The team reads it and any team member can set it or add to it, the same way
-- they share the ledger itself. A single row is enforced by the boolean key.

create table public.finance_savings_goal (
  id boolean primary key default true check (id),
  title text not null default 'Savings goal' check (char_length(btrim(title)) between 1 and 120),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  saved_amount numeric(14, 2) not null default 0 check (saved_amount >= 0),
  target_date date,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger finance_savings_goal_touch_updated_at
  before update on public.finance_savings_goal
  for each row execute function public.touch_credentials_updated_at();

alter table public.finance_savings_goal enable row level security;

-- Every team member reads the goal.
create policy "Team reads the savings goal"
on public.finance_savings_goal for select to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'staff'::public.app_role)
  or public.has_role((select auth.uid()), 'support'::public.app_role)
);

create policy "Team sets the savings goal"
on public.finance_savings_goal for insert to authenticated
with check (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'staff'::public.app_role)
  or public.has_role((select auth.uid()), 'support'::public.app_role)
);

create policy "Team updates the savings goal"
on public.finance_savings_goal for update to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'staff'::public.app_role)
  or public.has_role((select auth.uid()), 'support'::public.app_role)
)
with check (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'staff'::public.app_role)
  or public.has_role((select auth.uid()), 'support'::public.app_role)
);

grant select, insert, update on public.finance_savings_goal to authenticated;
