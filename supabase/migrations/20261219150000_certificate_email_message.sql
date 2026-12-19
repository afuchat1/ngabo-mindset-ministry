-- Administrators can add their own message to the certificate email, written with
-- the same rich-text editor used for reports and newsletters.
alter table public.certificates
  add column if not exists email_message text not null default ''
  check (char_length(email_message) <= 20000);
