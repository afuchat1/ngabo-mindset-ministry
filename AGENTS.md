<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Place photos inside aspect-ratio wrappers with absolutely positioned, cover-fitted images so native image dimensions cannot change the layout.
- Keep the floating WhatsApp contact in a standalone homepage control with semantic brand color tokens so it remains independent of page layout.
- Import site photos as bundled local image files so photo delivery does not depend on the preview asset proxy; retain existing CDN pointers for earlier deployments.
- Store event announcements in Supabase with time-window public read policies and protected user_roles; all management server functions verify the caller's role using the user-scoped client so private schedules cannot leak.
- Schedule announcement visibility in Africa/Kampala time and persist UTC timestamps; enforce dates and safe links in both server validation and database triggers.
- Keep one root auth transition listener and function bearer middleware; admin pages live under the client-only authenticated layout because sessions are browser-owned.
- Keep products in a public-readable, admin-write table; product mutations verify roles through authenticated server functions to prevent unauthorized changes.
- Product covers use administrator-provided HTTPS URLs as an explicit exception to bundled site photos; stable aspect-ratio wrappers and failure states protect layout.
- Store product placement as top or bottom in the products table and render separate admin sections; only top products enter the slider, and each large preview randomly selects from its own group after hydration so selecting a cover never changes the bottom preview.
- Keep the original bundled hero photo as the first and fallback image; admin-managed HTTPS photo links are stored in hero_images with public reads and role-verified mutations, and only successfully loaded photos enter the client-side crossfade rotation so loading failures cannot blank the hero.
- Use one shared developer credit with currentColor SVG paths and foreground contrast computed from ancestor backgrounds; keep the company attribution in SSR text and homepage WebSite creator metadata so it is accessible to crawlers.
- Keep scheduled updates and ads in a separate table with time-window visitor reads and role-verified admin functions; randomly select one eligible post per homepage visit after hydration and retain it until expiry so background refreshes do not shuffle the preview. Administrator HTTPS image links are allowed for this managed content.
- Member management uses role-checked private SQL helpers with public invoker wrappers and authenticated server functions; this enables team-created tickets and counted account activity without exposing other members' data or granting role-edit access to staff.
