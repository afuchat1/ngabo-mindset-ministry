/**
 * Cloudflare Turnstile guards the sign-in, registration and resend-verification
 * forms in production. The development server (and the Base44 preview, which runs
 * `vite dev`) skips the widget so the forms stay usable while developing;
 * `import.meta.env.DEV` is false in every production build, so the check is
 * always enforced once the app is deployed.
 */
export const humanVerificationRequired = !import.meta.env.DEV;

/** Placeholder token used by the development build in place of a real Turnstile token. */
export const HUMAN_VERIFICATION_DEV_TOKEN = "development-preview";
