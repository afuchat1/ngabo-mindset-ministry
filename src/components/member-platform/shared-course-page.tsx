import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Download, Lock } from "lucide-react";
import { CoursePreview } from "./course-preview";
import { CourseComments } from "./course-comments";
import { letterOrg } from "@/lib/letters";
import { sharedCourseQuery } from "@/lib/course-share.query";
import "./course-studio.css";

// The page a shared course link opens. Course details are visible, but the
// lesson itself only opens for a signed-in approved member who has joined it.
export function SharedCoursePage({ token }: { token: string }) {
  const query = useQuery(sharedCourseQuery(token));
  const [error, setError] = useState("");
  const course = query.data ?? null;
  const canRead = Boolean(course?.can_read);

  async function savePdf() {
    if (!course || !canRead) return;
    setError("");
    try {
      const { downloadCoursePdf } = await import("@/lib/course-pdf");
      await downloadCoursePdf(course);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the PDF.");
    }
  }

  return (
    <main className="share-course-page">
      <div className="share-course-inner">
        <header className="share-course-bar">
          <div>
            <p className="share-course-org">{letterOrg.name}</p>
            <p className="share-course-note">Shared course</p>
          </div>
          {course && canRead && (
            <button type="button" className="share-course-download" onClick={() => void savePdf()}>
              <Download size={15} aria-hidden="true" /> Download PDF
            </button>
          )}
        </header>

        {query.isPending ? (
          <p className="share-course-state">Opening the course…</p>
        ) : query.isError ? (
          <p className="share-course-state" role="alert">
            This course could not be opened. Check the link and try again.
          </p>
        ) : !course ? (
          <div className="share-course-state">
            <h1>This course is not available</h1>
            <p>
              The link may have been withdrawn, or it was never valid. Ask the sender for a new one.
            </p>
          </div>
        ) : !canRead ? (
          <div className="share-course-state">
            <Lock size={20} aria-hidden="true" />
            <h1>{course.title}</h1>
            <p>{course.description || "This course is shared with NGABO members."}</p>
            <p>Sign in as an approved member and join this course to read the lesson.</p>
            <Link to="/dashboard/courses" className="course-share-join">
              Sign in and open courses
            </Link>
          </div>
        ) : (
          <>
            <CoursePreview course={course}>
              <CourseComments courseId={course.id} />
            </CoursePreview>
            {error && (
              <p className="mp-form-error" role="alert">
                {error}
              </p>
            )}
            <p className="share-course-foot">
              Shared by {letterOrg.name} · {letterOrg.website}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
