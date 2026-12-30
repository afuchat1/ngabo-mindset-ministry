// How a video link pasted into a chat is shown. YouTube and Vimeo play inside
// the message; a direct video file plays as a file; TikTok has no embeddable
// player, so its link opens on TikTok. Links are never fetched on the server.

export type VideoLink =
  | {
      kind: "embed";
      provider: "youtube" | "vimeo";
      label: string;
      href: string;
      src: string;
      thumbnail: string | null;
    }
  | { kind: "file"; label: string; src: string }
  | { kind: "external"; provider: "tiktok"; label: string; href: string };

const bareHost = /^[\w-]+(\.[\w-]+)+(\/|$)/;

function hrefOf(value?: string | null) {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return bareHost.test(raw) ? `https://${raw}` : null;
}

function youtubeId(url: URL) {
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  if (host === "youtu.be") return /^\/([A-Za-z0-9_-]{6,})/.exec(url.pathname)?.[1] ?? null;
  const query = url.searchParams.get("v");
  if (query && /^[A-Za-z0-9_-]{6,}$/.test(query)) return query;
  return /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/.exec(url.pathname)?.[1] ?? null;
}

function vimeoId(url: URL) {
  return /(?:video\/)?(\d{6,})/.exec(url.pathname)?.[1] ?? null;
}

export function videoLink(value?: string | null): VideoLink | null {
  const href = hrefOf(value);
  if (!href) return null;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();

  if (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    const id = youtubeId(url);
    if (!id) return null;
    return {
      kind: "embed",
      provider: "youtube",
      label: "YouTube video",
      href,
      // The privacy-friendly host accepts embedding from any page, where the
      // standard player can refuse a site it does not recognise.
      src: `https://www.youtube-nocookie.com/embed/${id}`,
      thumbnail: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
    };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = vimeoId(url);
    if (!id) return null;
    return {
      kind: "embed",
      provider: "vimeo",
      label: "Vimeo video",
      href,
      src: `https://player.vimeo.com/video/${id}`,
      thumbnail: null,
    };
  }

  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return { kind: "external", provider: "tiktok", label: "TikTok video", href };
  }

  if (/\.(mp4|m4v|webm|ogv|ogg|mov)$/i.test(url.pathname)) {
    return { kind: "file", label: "Video", src: href };
  }

  return null;
}

/** The label a chat list or a reply quote shows for a message that is only a video link. */
export function videoMessageLabel(body?: string | null) {
  const text = (body ?? "").trim();
  if (!text || /\s/.test(text)) return null;
  const link = videoLink(text);
  if (!link) return null;
  return link.kind === "file" ? "🎬 Video" : `🎬 ${link.label}`;
}
