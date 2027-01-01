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

## File uploads (AfuCloud)

Every upload (chat pictures, videos, documents, course banners and letter images)
goes straight to AfuCloud (cloud.afuchat.com) and is referenced by the public URL it
returns. The API key is read only on the server, so add both values as Worker secrets
(same place as the other Worker secrets) and redeploy:

- `AFUCLOUD_API_KEY` — AfuCloud API key
- `AFUCLOUD_PROJECT_ID` — AfuCloud project that stores the files

Without them uploads report that file uploads are not configured yet; nothing else in
the app depends on them.

The live custom domain `ngabomma.org` is served by the `afu-ngabo-mindset-ministry-*`
Worker, while `wrangler deploy` from this repository publishes
`ngabo-mindset-ministry`. Worker secrets are per Worker, so set the AfuCloud and Resend
values on the Worker that serves the live domain as well.

## Edge protection

The `ngabomma.org` zone has Cloudflare Bot Fight Mode and JavaScript detections enabled, security level High, HTTPS redirection enabled, crawler protection enabled, content-bot blocking enabled, and AI-training use disallowed. Cloudflare DDoS protection remains active at the zone edge.
