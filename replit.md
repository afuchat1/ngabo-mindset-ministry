# Running on Replit

This is the imported NGABO Mindset & Ministry app. Preserve its React,
TanStack Start, Vite, Bun, Supabase, and Cloudflare structure. Follow `AGENTS.md`
and the official brand guidance in `README.md`.

## Development

- Dependencies are installed using Bun and the existing `bun.lock`.
- Press **Run** to start the `Start application` workflow (`bun run dev`).
- Vite binds to `0.0.0.0:5000`, with proxy hosts allowed for Replit Preview.
- `bun run build` builds the existing Cloudflare deployment target; it does not
  publish the app to Replit.
- `bun run test` runs Vitest; `bun x tsc --noEmit` checks TypeScript.

## External services and current limits

- The app retains the repository's existing Supabase project and public
  publishable configuration. No database was migrated or replaced.
- Sign-in and registration use Cloudflare Turnstile. The imported server expects
  `TURNSTILE_SECRET_KEY` through a Cloudflare Worker environment and accepts only
  `ngabomma.org` and `www.ngabomma.org` as verification hostnames.
  Replit sign-in needs an explicit environment adapter and an approved preview
  hostname configuration, plus the matching secret through Replit Secrets.
  Do not disable verification or use invented credentials.
- The email signup redirect in `src/routes/auth.tsx` points at the original
  production domain. Preview auth also requires an appropriate Supabase
  redirect allowlist and a deliberate callback configuration.
- The service-role client is not used by current app handlers; do not request or
  add a Supabase service-role secret merely to display the website.

## Setup verification

- Homepage rendered successfully in a browser; homepage and `/auth` returned 200.
- The existing Cloudflare production build passed.
- Existing checks are not clean: five test suites failed while importing Zod
  (`z.object` was undefined), and TypeScript reported five errors involving
  admin support links, quiz RPC arguments, and email search parameters.
- Signed-in member/admin pages and signup/email flows were not verified.
