-- Administrator letters: branded letters written in the administration
-- workspace, then printed or emailed to a recipient. Letters are private to
-- administrators, so every policy is role-checked.

create table public.letters (
  id uuid primary key default gen_random_uuid(),
  recipient text not null default 'To whom it may concern' check (char_length(recipient) <= 400),
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  body text not null default '' check (char_length(body) <= 40000),
  closing text not null default 'With gratitude and blessings,' check (char_length(closing) <= 160),
  signers text not null default '' check (char_length(signers) <= 300),
  signer_role text not null default '' check (char_length(signer_role) <= 240),
  letter_date date not null default ((now() at time zone 'Africa/Kampala')::date),
  status text not null default 'draft' check (status in ('draft', 'sent')),
  sent_to text check (char_length(sent_to) <= 320),
  sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index letters_created_at_idx on public.letters (created_at desc);

create trigger letters_touch_updated_at
  before update on public.letters
  for each row execute function public.touch_credentials_updated_at();

alter table public.letters enable row level security;

create policy "Admins read letters"
on public.letters for select to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins add letters"
on public.letters for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins update letters"
on public.letters for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins delete letters"
on public.letters for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update, delete on public.letters to authenticated;
