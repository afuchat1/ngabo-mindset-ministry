// A shared letter travels in two shapes: a marker inside a chat message, and a
// link for people outside the platform. Both carry the same token, which the
// database resolves to one letter.

export type SharedLetter = {
  recipient: string;
  subject: string;
  body: string;
  closing: string;
  signers: string;
  signer_role: string;
  letter_date: string;
  signatures?: import("./letters").LetterSignatures | undefined;
};

const MARKER = /^\[\[letter:([A-Za-z0-9]{20,64})\]\]$/;

export function letterShareMarker(token: string) {
  return `[[letter:${token}]]`;
}

/** The share token when a chat message carries a shared letter, otherwise null. */
export function parseLetterShareToken(body?: string | null) {
  if (!body) return null;
  const match = body.trim().match(MARKER);
  return match ? match[1]! : null;
}

export function letterShareLink(token: string) {
  const origin =
    typeof window === "undefined" ? "https://www.ngabomma.org" : window.location.origin;
  return `${origin}/share/letter/${token}`;
}

/** Plain opening lines of the letter, for the chat card and link previews. */
export function letterExcerpt(html: string, limit = 170) {
  const text = html
    .replace(/<\s*br\s*\/?>/gi, " ")
    .replace(/<\s*\/\s*(p|div|li|h1|h2|h3|h4|blockquote)\s*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text;
}
