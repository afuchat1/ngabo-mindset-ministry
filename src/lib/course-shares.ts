// A shared course travels in two shapes, the same way a letter does: a marker
// inside a chat or support message, and a link for people outside the platform.
// Both carry the same token, which the database resolves to one course.

const MARKER = /^\[\[course:([A-Za-z0-9]{20,64})\]\]$/;

export function courseShareMarker(token: string) {
  return `[[course:${token}]]`;
}

/** The share token when a chat message carries a shared course, otherwise null. */
export function parseCourseShareToken(body?: string | null) {
  if (!body) return null;
  const match = body.trim().match(MARKER);
  return match ? match[1]! : null;
}

export function courseShareLink(token: string) {
  const origin =
    typeof window === "undefined" ? "https://www.ngabomma.org" : window.location.origin;
  return `${origin}/share/course/${token}`;
}

/** A course opened from a share link: details always, lesson only when joined. */
export type SharedCourse = {
  id: string;
  title: string;
  description: string;
  banner_url: string | null;
  content_format: string;
  audio_url: string | null;
  audio_station: string | null;
  video_url: string | null;
  body_html: string;
  price: number;
  currency: string;
  created_at: string;
  can_read: boolean;
};
