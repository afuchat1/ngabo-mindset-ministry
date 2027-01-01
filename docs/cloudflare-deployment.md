# Cloudflare deployment

NGABO runs as a TanStack Start application on Cloudflare Workers. It is not a static Pages export.

## Build and deployment

- Worker: `ngabo-mindset-ministry`
- Production branch: `main`
- Build: `npm install && npm run build`
- Deploy: `npx wrangler deploy`
- Branch and pull-request deploy: `npx wrangler preview`
- Worker preview hostname: `ngabo-mindset-ministry.afuchatgroup.workers.dev`
- Custom hostnames: `ngabomma.org` and `www.ngabomma.org`

Branch and pull-request builds deploy with `wrangler preview`, which refuses to run unless the Wrangler configuration contains a `previews` block. `wrangler.jsonc` keeps an empty `previews` block for that reason; the Cloudflare Vite plugin copies it into the generated `dist/server/wrangler.json` the deploy step reads. Each branch gets a preview at `https://<branch>-ngabo-mindset-ministry.afuchatgroup.workers.dev`.

The application uses Supabase directly. Supabase project configuration remains in the generated client module; no Vercel runtime is required.

## Human verification

The sign-in and registration form uses Cloudflare Turnstile in managed mode. The browser receives only the public site key. Every submitted token is validated by the Worker against Cloudflare Siteverify, and the hostname is restricted to `ngabomma.org` and `www.ngabomma.org`.

Before enabling the custom domains, add this Worker secret:

- Name: `TURNSTILE_SECRET_KEY`
- Value: the secret key for the NGABO Human Verification Turnstile widget

In Cloudflare Dashboard, open **Workers & Pages → ngabo-mindset-ministry → Settings → Variables and Secrets**, add it as a **Secret**, and redeploy. Never put the secret in source control or a `vars` block.

A Turnstile token can only be checked once, so `POST /api/verify-human` sets a short-lived (30 minute) signed, HttpOnly cookie after the first successful check. Later sign-in, registration, resend and password-reset attempts from the same browser are accepted on that cookie without re-running the widget; the widget is only reset when a token is rejected or the session expires.

## File uploads (AfuCloud)

Every upload (chat pictures, videos, documents, course banners and letter images)
goes straight to AfuCloud (cloud.afuchat.com) and is referenced by the public URL it
returns. The API key is read only on the server, so add both values as Worker secrets
(same place as the Turnstile secret) and redeploy:

- `AFUCLOUD_API_KEY` — AfuCloud API key
- `AFUCLOUD_PROJECT_ID` — AfuCloud project that stores the files

Without them uploads report that file uploads are not configured yet; nothing else in
the app depends on them.

## Edge protection

The `ngabomma.org` zone has Cloudflare Bot Fight Mode and JavaScript detections enabled, security level High, HTTPS redirection enabled, crawler protection enabled, content-bot blocking enabled, and AI-training use disallowed. Cloudflare DDoS protection remains active at the zone edge.
