// What kind of lesson a course is, and how its media link is played. A course
// is written notes (text and pictures), an audio lesson or a video lesson; the
// links are always HTTPS and are never fetched on the server.

export type CourseFormat = "text" | "audio" | "video";

export const courseFormats: Array<{
  key: CourseFormat;
  label: string;
  hint: string;
}> = [
  { key: "text", label: "Reading", hint: "Written notes with pictures and links" },
  { key: "audio", label: "Audio", hint: "A lesson members listen to" },
  { key: "video", label: "Video", hint: "A lesson members watch" },
];

export function courseFormatOf(value?: string | null): CourseFormat {
  return value === "audio" || value === "video" ? value : "text";
}

export function courseFormatLabel(value?: string | null) {
  return courseFormats.find((format) => format.key === courseFormatOf(value))?.label ?? "Reading";
}

export function isHttpsLink(value?: string | null) {
  return typeof value === "string" && /^https:\/\/\S+$/i.test(value.trim());
}

/** MMRadio UG stations a course audio lesson can stream. */
export type RadioStationKey = "english" | "luganda";

export const radioStations: Array<{
  key: RadioStationKey;
  label: string;
  available: boolean;
}> = [
  { key: "english", label: "English", available: true },
  { key: "luganda", label: "Luganda", available: false },
];

/** The proxy path the browser plays; the real station address stays on the server. */
export function radioStreamSrc(station?: string | null) {
  const found = radioStations.find((item) => item.key === station && item.available);
  return found ? `/api/radio-stream?station=${found.key}` : null;
}

export function hasRadioStation(station?: string | null) {
  return radioStreamSrc(station) !== null;
}

export type CourseAudioSource =
  | { kind: "link"; src: string }
  | { kind: "radio"; src: string; station: RadioStationKey; label: string };

/** The audio lesson a course plays: a pasted HTTPS link or an MMRadio UG station. */
export function courseAudioSource(course: {
  audio_url?: string | null;
  audio_station?: string | null;
}): CourseAudioSource | null {
  const station = radioStations.find(
    (item) => item.key === course.audio_station && item.available,
  );
  if (station) {
    return {
      kind: "radio",
      src: `/api/radio-stream?station=${station.key}`,
      station: station.key,
      label: `MMRadio UG · ${station.label}`,
    };
  }
  return isHttpsLink(course.audio_url)
    ? { kind: "link", src: (course.audio_url as string).trim() }
    : null;
}

/**
 * The format a course is filed under, taken from the media it actually carries.
 * Notes, an audio lesson and a video lesson are independent: a course may have
 * one of them, both kinds of media, or all three.
 */
export function courseFormatFromLinks(
  audioUrl?: string | null,
  videoUrl?: string | null,
  audioStation?: string | null,
): CourseFormat {
  if (isHttpsLink(videoUrl)) return "video";
  if (isHttpsLink(audioUrl) || hasRadioStation(audioStation)) return "audio";
  return "text";
}

/** A readable label that names both kinds of media when a course has them. */
export function courseFormatLabelFor(course: {
  content_format?: string | null;
  audio_url?: string | null;
  audio_station?: string | null;
  video_url?: string | null;
}) {
  const audio = isHttpsLink(course.audio_url) || hasRadioStation(course.audio_station);
  const video = isHttpsLink(course.video_url);
  if (audio && video) return "Audio & video";
  if (video) return "Video";
  if (audio) return "Audio";
  return courseFormatLabel(course.content_format);
}

/** YouTube and Vimeo links become a player; other links play as a file. */
export function videoPlayer(url?: string | null) {
  const link = (url ?? "").trim();
  if (!isHttpsLink(link)) return null;
  const youtube =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i.exec(link);
  if (youtube?.[1]) {
    // The privacy-friendly host accepts embedding from any site, where the
    // standard player can refuse a page it does not recognise.
    return { kind: "iframe" as const, src: `https://www.youtube-nocookie.com/embed/${youtube[1]}` };
  }
  const vimeo = /vimeo\.com\/(?:video\/)?(\d{6,})/i.exec(link);
  if (vimeo?.[1]) {
    return { kind: "iframe" as const, src: `https://player.vimeo.com/video/${vimeo[1]}` };
  }
  return { kind: "file" as const, src: link };
}

/** A short, readable line taken from the lesson notes. */
export function courseExcerpt(html: string | null | undefined, limit = 170) {
  const text = (html ?? "")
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
