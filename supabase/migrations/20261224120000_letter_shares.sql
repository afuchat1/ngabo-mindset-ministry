-- Shareable letters: an administrator mints a link for one letter, in-app chats
-- carry that link so members can preview the letter, and anyone holding the
-- token can read that single letter without an account. The token is the only
-- way in, and revoking the share closes it.

create table public.letter_shares (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.letters(id) on delete cascade,
  token text not null unique check (char_length(token) between 20 and 64),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index letter_shares_letter_idx on public.letter_shares (letter_id) where revoked_at is null;

alter table public.letter_shares enable row level security;

create policy "Admins read letter shares"
on public.letter_shares for select to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins add letter shares"
on public.letter_shares for insert to authenticated
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins update letter shares"
on public.letter_shares for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Admins delete letter shares"
on public.letter_shares for delete to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

grant select, insert, update, delete on public.letter_shares to authenticated;

-- Resolves one shared letter from its token. Security definer so a recipient
-- without an account can read it; the exact token is the only way in, and the
-- response carries nothing about the letter's owner or status.
create or replace function public.shared_letter(_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_letter public.letters;
begin
  if _token is null or char_length(_token) < 20 then
    return null;
  end if;

  select l.* into v_letter
  from public.letter_shares s
  join public.letters l on l.id = s.letter_id
  where s.token = _token and s.revoked_at is null
  limit 1;

  if v_letter.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'recipient', v_letter.recipient,
    'subject', v_letter.subject,
    'body', v_letter.body,
    'closing', v_letter.closing,
    'signers', v_letter.signers,
    'signer_role', v_letter.signer_role,
    'letter_date', v_letter.letter_date
  );
end;
$$;

revoke all on function public.shared_letter(text) from public;
grant execute on function public.shared_letter(text) to anon, authenticated;
