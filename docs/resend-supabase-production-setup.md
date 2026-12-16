# Resend and Supabase email setup

The app sends approval and support messages through Resend from `updates@ngabomma.org`. The API key is read only by server-side code. Do not add it to a browser-exposed `VITE_` variable.

## Replit and Vercel environment

Configure these server environment values in both environments that run the application:

- `RESEND_API_KEY` — a Resend API key, stored as a secret.
- `RESEND_FROM_EMAIL` — `updates@ngabomma.org`.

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
