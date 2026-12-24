// Supabase sends password-recovery emails to the project's Site URL whenever the
// requested redirect is not on its allowlist, so a recovery link can land on any
// page. The auth client parses and clears the one-time token from the address bar
// as soon as it initialises, so this runs first (see the import order in
// src/routes/__root.tsx) and moves the token to the reset page untouched.

const RESET_PATH = "/reset-password";

/** True when the address carries a password-recovery token. */
export function isRecoveryLink(search: string, hash: string): boolean {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  if (hashParams.get("type") === "recovery") return true;
  return new URLSearchParams(search).get("type") === "recovery";
}

/** Sends the browser to the reset page with the link's token intact. */
export function forwardRecoveryLink(location: Location): boolean {
  if (location.pathname === RESET_PATH) return false;
  if (!isRecoveryLink(location.search, location.hash)) return false;
  const keepsSearch = new URLSearchParams(location.search).get("token_hash") ? location.search : "";
  location.replace(`${RESET_PATH}${keepsSearch}${location.hash}`);
  return true;
}

if (typeof window !== "undefined") {
  forwardRecoveryLink(window.location);
}
