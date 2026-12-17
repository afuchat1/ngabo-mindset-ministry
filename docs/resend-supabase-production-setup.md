# Resend and Supabase email setup

The app sends approval and support messages through Resend from `updates@ngabomma.org`. The API key is read only by server-side code. Do not add it to a browser-exposed `VITE_` variable.

## Replit and Vercel environment

Configure these server environment values in both environments that run the application:

- `RESEND_API_KEY` — a Resend API key, stored as a secret. The edge function cannot work without it.
- `RESEND_FROM_EMAIL` — optional; the function already defaults to `NGABO (MMA) <updates@ngabomma.org>`, so set it only to change the sender.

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

Account status emails are sent from the administrator's dashboard request, which is the
only caller that can present a signed-in user token to the `platform-email` edge
function. `reviewMemberApproval` updates `member_approvals`, reads the member's address
from `member_profiles`, sends the message through the function, and returns the
delivery result so the member dialog can say whether the email was sent or why not. A
mail failure never blocks the approval itself.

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

Member approval, rejection and ticket emails are sent by the Supabase edge function `platform-email` in project `iethyrkvhonpzzhsieay`. It reads the Resend credentials from that project's **edge-function secrets** — not from the Auth SMTP settings and not from the app's own environment.

Check the deployed function:

```sh
curl -s -X POST "https://iethyrkvhonpzzhsieay.supabase.co/functions/v1/platform-email" \
  -H "Authorization: Bearer <project publishable key>" \
  -H "Content-Type: application/json" \
  -d '{"kind":"member","to":"delivered@resend.dev","subject":"NGABO test","message":"Config check"}'
```

A reply of `{"sent":false,"reason":"email_configuration_missing"}` means the function cannot see its Resend values, so no account-update email is delivered. Set them as edge-function secrets for that project, using the names the function reads (`RESEND_API_KEY` and `RESEND_FROM_EMAIL` in this repository's setup):

```sh
supabase secrets set RESEND_API_KEY=... RESEND_FROM_EMAIL=updates@ngabomma.org --project-ref iethyrkvhonpzzhsieay
```

`{"sent":true}` means the function accepted the message. The administrator member dialog reports the same result after each approval or decline.

The application cannot change DNS ownership or Supabase Auth's project-level SMTP settings from its browser client. Until these steps are complete, the platform can still create accounts and approval requests, but branded verification delivery is not confirmed. If Resend mail is missing its server environment configuration, member/admin actions remain saved and the UI reports the email setup requirement.

## New member notification

When a member signs in for the first time, the app asks `platform-email` for a `{"kind":"new_member"}` notice. The function reads the administrators' addresses itself (`admin_notification_emails()`), always copies `updates@ngabomma.org`, and sends from the same verified sender. `claim_member_join_notification()` records the send in `member_join_notifications`, so one member produces one notice even if they sign in from several devices; if every send fails the record is removed so the next sign-in retries.
