import type { ReactNode } from "react";
import { BookOpen, Headphones, PlayCircle } from "lucide-react";
import {
  courseAudioSource,
  courseFormatFromLinks,
  courseFormatLabelFor,
  videoPlayer,
} from "@/lib/course-media";
import type { CourseDocument } from "@/lib/course-pdf";
import "./course-studio.css";

function FormatIcon({ format }: { format: string }) {
  if (format === "audio") return <Headphones size={13} aria-hidden="true" />;
  if (format === "video") return <PlayCircle size={13} aria-hidden="true" />;
  return <BookOpen size={13} aria-hidden="true" />;
}

function priceLabel(price: number, currency: string) {
  if (!price) return "Free";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(price);
  } catch {
    return `${currency} ${price}`;
  }
}

// The course as a member reads it: banner, the lesson player for the course's
// format, and the notes written in the editor. The same view is used by the
// administrator's preview step, the member dashboard and a shared link.
export function CoursePreview({
  course,
  children,
  compact = false,
  locked = false,
}: {
  course: CourseDocument;
  children?: ReactNode;
  compact?: boolean;
  locked?: boolean;
}) {
  // Notes, audio and video are independent: a course shows whichever of them
  // the administrator actually added, and nothing for the ones left empty.
  const format = courseFormatFromLinks(course.audio_url, course.video_url, course.audio_station);
  const audio = courseAudioSource(course);
  const player = videoPlayer(course.video_url);
  const hasNotes = Boolean(course.body_html);

  return (
    <article className={`course-preview ${compact ? "is-compact" : ""}`}>
      {course.banner_url ? (
        <div className="course-banner">
          <img src={course.banner_url} alt="" loading="lazy" />
        </div>
      ) : (
        <div className="course-banner is-fallback" aria-hidden="true">
          <BookOpen size={26} />
        </div>
      )}

      <div className="course-preview-body">
        <div className="course-preview-meta">
          <span className={`course-format is-${format}`}>
            <FormatIcon format={format} /> {courseFormatLabelFor(course)}
          </span>
          <span className="course-preview-price">{priceLabel(course.price, course.currency)}</span>
        </div>

        <h1 className="course-preview-title">{course.title || "Untitled course"}</h1>
        {course.description.trim() && (
          <p className="course-preview-summary">{course.description}</p>
        )}

        {audio && (
          <div className="course-player">
            {audio.kind === "radio" && <p className="course-player-station">{audio.label}</p>}
            <audio controls preload="none" src={audio.src} className="course-audio">
              Your browser cannot play this audio lesson.
            </audio>
            <a href={audio.src} target="_blank" rel="noreferrer" className="course-player-link">
              Open the audio in a new tab
            </a>
          </div>
        )}

        {player && (
          <div className="course-player">
            <div className="course-player-video">
              {player.kind === "iframe" ? (
                <iframe
                  src={player.src}
                  title={`${course.title} video lesson`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              ) : (
                <video controls preload="none" src={player.src} playsInline>
                  Your browser cannot play this video lesson.
                </video>
              )}
            </div>
            <a
              href={course.video_url ?? player.src}
              target="_blank"
              rel="noreferrer"
              className="course-player-link"
            >
              Open the video in a new tab
            </a>
          </div>
        )}

        {hasNotes && (
          <div
            className="course-notes"
            dangerouslySetInnerHTML={{ __html: course.body_html ?? "" }}
          />
        )}

        {!audio && !player && !hasNotes && (
          <p className="course-player-empty">
            {locked ? "Join this course to read the full lesson." : "This lesson has no content yet."}
          </p>
        )}

        {children}
      </div>
    </article>
  );
}
