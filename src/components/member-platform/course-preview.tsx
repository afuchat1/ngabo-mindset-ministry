import type { ReactNode } from "react";
import { BookOpen, Headphones, PlayCircle } from "lucide-react";
import { courseFormatLabel, courseFormatOf, videoPlayer } from "@/lib/course-media";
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
}: {
  course: CourseDocument;
  children?: ReactNode;
  compact?: boolean;
}) {
  const format = courseFormatOf(course.content_format);
  const player = format === "video" ? videoPlayer(course.video_url) : null;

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
            <FormatIcon format={format} /> {courseFormatLabel(format)}
          </span>
          <span className="course-preview-price">{priceLabel(course.price, course.currency)}</span>
        </div>

        <h1 className="course-preview-title">{course.title || "Untitled course"}</h1>
        {course.description.trim() && (
          <p className="course-preview-summary">{course.description}</p>
        )}

        {format === "audio" &&
          (course.audio_url ? (
            <div className="course-player">
              <audio controls preload="none" src={course.audio_url} className="course-audio">
                Your browser cannot play this audio lesson.
              </audio>
              <a
                href={course.audio_url}
                target="_blank"
                rel="noreferrer"
                className="course-player-link"
              >
                Open the audio in a new tab
              </a>
            </div>
          ) : (
            <p className="course-player-empty">The audio for this lesson has not been added yet.</p>
          ))}

        {format === "video" &&
          (player ? (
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
          ) : (
            <p className="course-player-empty">The video for this lesson has not been added yet.</p>
          ))}

        {course.body_html ? (
          <div className="course-notes" dangerouslySetInnerHTML={{ __html: course.body_html }} />
        ) : (
          <p className="course-player-empty">Lesson notes have not been written yet.</p>
        )}

        {children}
      </div>
    </article>
  );
}
