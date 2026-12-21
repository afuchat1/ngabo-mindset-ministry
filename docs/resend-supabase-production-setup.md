# Resend and Supabase email setup

The app sends approval and support messages through Resend from `updates@ngabomma.org`. The API key is read only by server-side code (`src/lib/platform-email.ts`, imported by server functions). Do not add it to a browser-exposed `VITE_` variable.

The `platform-email` edge function is no longer in the delivery path: the application
server sends through the Resend API itself, so the credentials live in the app's own
server environment.

## Replit and Vercel environment

Configure these server environment values in both environments that run the application:

- `RESEND_API_KEY` — a Resend API key, stored as a secret. No email is sent without it.
- `RESEND_FROM_EMAIL` — optional; the sender defaults to `NGABO (MMA) <updates@ngabomma.org>`, so set it only to change it.

Replit currently has the API key and sender address. Vercel has a separate environment-variable store; add both there for production mail to work and redeploy after saving them.

## Verify the sender domain

In Resend, verify `ngabomma.org` and publish the exact DNS records Resend provides. Do not guess or alter the record values. Sending can fail until Resend reports the domain as verified.

## Brand Supabase verification email

Supabase Auth sends the signup verification link. To use the verified Resend domain for that message, configure custom SMTP for the Supabase project:

1. In Supabase project settings, open Authentication email/SMTP settings and enable custom SMTP.
2. Use host `smtp.resend.com`, port `465` or `587`, username `resend`, and the Resend API key as the SMTP password.
3. Set the sender address to `updates@ngabomma.org` and the sender name to `NGABO (MMA)`.
4. Keep the confirmation template's confirmation URL placeholder intact.
5. Allow the deployed site's `/auth` URL in Supabase Auth redirect URLs. Add the Replit preview URL only if verification testing in preview is needed.
6. Register a fresh test account and confirm the verification link returns to the deployed site before opening member features.

## How approval and decline emails are sent

Account status emails are sent from the administrator's dashboard request.
`reviewMemberApproval` updates `member_approvals`, reads the member's address from
`member_profiles`, posts the message to the Resend API with the server's
`RESEND_API_KEY`, and returns the delivery result so the member dialog can say whether
the email was sent or why not. A mail failure never blocks the approval itself.
Support and new-member notices go to the team inbox `updates@ngabomma.org`; the member
address is only ever used for that member's own messages.

Migration `supabase/migrations/20261216120000_member_approval_email_trigger.sql`
originally queued these emails from an `after update of status` trigger on
`member_approvals`. That trigger is removed by
`supabase/migrations/20261217130000_approval_email_from_dashboard.sql`: the database
can only present the project's public key, which the function gateway rejects with
`Invalid JWT`, so no status email was ever delivered that way. The trigger migration
also adds `rejection_reason` (up to 500 characters); an administrator enters it when
declining, the decline email includes it, and the member sees it on
`/pending-approval`. The notification columns stay for delivery history.

Apply both migrations to project `iethyrkvhonpzzhsieay` before deploying this code:

```sh
supabase db push --project-ref iethyrkvhonpzzhsieay
```

## If approval emails do not arrive

Member approval, rejection, support and new-member emails are sent by the application
server through the Resend API. It reads `RESEND_API_KEY` and `RESEND_FROM_EMAIL` from
the server environment — not from the Supabase Auth SMTP settings and not from the
Supabase project's edge-function secrets.

Check the values inside the running app service (presence only — never print them):

```sh
docker compose --project-name app --project-directory "$BASE44_PROJECT_ROOT" \
  -f "$BASE44_CONFIG_ROOT/docker-compose.base44.yml" exec -T web sh -c \
  'printenv RESEND_API_KEY >/dev/null && echo key-present || echo key-missing'
```

A `missing_configuration` result in the administrator member dialog means the server
process cannot see `RESEND_API_KEY`, so no account-update email is delivered. A
`provider_rejected` result means Resend refused the message: check that the key is
active and that `ngabomma.org` is verified in Resend. In the Base44 sandbox both values
arrive through `/run/base44/app.env`; in Replit, Vercel or Cloudflare set them in that
platform's own environment-variable store and redeploy.

The application cannot change DNS ownership or Supabase Auth's project-level SMTP settings from its browser client. Until these steps are complete, the platform can still create accounts and approval requests, but branded verification delivery is not confirmed. If Resend mail is missing its server environment configuration, member/admin actions remain saved and the UI reports the email setup requirement.

## Monthly finance summary

The administration receives one email a month describing the shared finance ledger:
income, expenses, balance, both category breakdowns, the largest entries and the
comparison with the month before. The wording and the numbers come from
`src/lib/finance-summary.ts`, and `sendFinanceMonthlySummary` /
`sendDueFinanceMonthlySummary` in `src/lib/finance.functions.ts` deliver it through
the same Resend path as every other platform email, with a plain-text and an HTML body.

- It is emailed to every administrator (`user_roles` role `admin`) at the start of the
  month, when the first administrator opens the administration workspace. There is no
  database cron job for it: the Supabase project's `platform-email` edge function is no
  longer in the delivery path (see above), so the application server sends it.
- `public.finance_summary_sends` records each month that was sent. Its partial unique
  index allows one open or successful send per month, so a second administrator opening
  the workspace at the same time cannot email the same month twice, and a failed send
  can be retried.
- An administrator can send the month they are looking at by hand from
  Administration → Finance → Monthly summary email, which also previews the exact
  email body.

## New member notification

When a member signs in for the first time, `notifyTeamOfNewMember` (`src/lib/notifications.functions.ts`) emails `updates@ngabomma.org` with the member's name and address from the same verified sender. The self-scoped `claim_member_join_notification()` records the send in `member_join_notifications` for the signed-in member only, so one member produces one notice even if they sign in from several devices; a failed send calls `release_member_join_notification()`, so the next visit retries.
