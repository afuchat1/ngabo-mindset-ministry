-- Signatures on letters: each signer can sign in the letter composer (draw or
-- type), and the signature travels with the letter to the printed, emailed and
-- shared copies. Signatures are a small jsonb map keyed by signer name.

alter table public.letters
  add column if not exists signatures jsonb not null default '{}'::jsonb;

alter table public.letters
  drop constraint if exists letters_signatures_size;

alter table public.letters
  add constraint letters_signatures_size check (pg_column_size(signatures) <= 600000);

-- Shared links carry the signatures too, so a recipient sees the signed letter.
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
    'letter_date', v_letter.letter_date,
    'signatures', v_letter.signatures
  );
end;
$$;

revoke all on function public.shared_letter(text) from public;
grant execute on function public.shared_letter(text) to anon, authenticated;
