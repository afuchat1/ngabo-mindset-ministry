import { useState } from "react";
import { ExternalLink, Play, Video } from "lucide-react";
import { videoLink, type VideoLink } from "@/lib/video-links";

/**
 * A pasted video link inside a chat message. YouTube and Vimeo show a poster
 * that plays the video in place, a video file plays in its own player, and
 * TikTok — which cannot be embedded — opens on TikTok.
 */
export function ChatVideoPreview({ href }: { href: string }) {
  const link = videoLink(href);
  if (!link) return null;

  if (link.kind === "file") {
    return (
      <video
        className="chat-video is-file"
        src={link.src}
        controls
        preload="metadata"
        playsInline
        aria-label="Video"
      />
    );
  }

  if (link.kind === "external") {
    return (
      <a
        className="chat-video-external"
        href={link.href}
        target="_blank"
        rel="noopener noreferrer nofollow"
      >
        <span className="chat-video-external-icon" aria-hidden="true">
          <Video size={18} />
        </span>
        <span className="chat-preview-text">
          <strong>{link.label}</strong>
          <span>Opens on TikTok</span>
        </span>
        <ExternalLink size={14} className="chat-preview-open" aria-hidden="true" />
      </a>
    );
  }

  return <EmbeddedVideo link={link} />;
}

function EmbeddedVideo({ link }: { link: Extract<VideoLink, { kind: "embed" }> }) {
  const [playing, setPlaying] = useState(false);
  return (
    <span className="chat-video">
      {playing ? (
        <iframe
          className="chat-video-frame"
          src={`${link.src}?autoplay=1`}
          title={link.label}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          loading="lazy"
        />
      ) : (
        <button
          type="button"
          className="chat-video-poster"
          onClick={() => setPlaying(true)}
          aria-label={`Play ${link.label}`}
        >
          {link.thumbnail ? (
            <img src={link.thumbnail} alt="" loading="lazy" />
          ) : (
            <span className="chat-video-poster-blank" aria-hidden="true" />
          )}
          <span className="chat-video-play" aria-hidden="true">
            <Play size={20} />
          </span>
        </button>
      )}
      <span className="chat-video-bar">
        <strong>{link.label}</strong>
        <a href={link.href} target="_blank" rel="noopener noreferrer nofollow">
          Open
        </a>
      </span>
    </span>
  );
}
