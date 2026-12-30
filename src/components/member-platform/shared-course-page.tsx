import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { CoursePreview } from "./course-preview";
import { letterOrg } from "@/lib/letters";
import { sharedCourseQuery } from "@/lib/course-share.query";
import "./course-studio.css";

// The page a shared course link opens. It needs no account: the token in the
// address is the whole permission, and the database returns nothing once the
// share is withdrawn or the course is archived.
export function SharedCoursePage({ token }: { token: string }) {
  const query = useQuery(sharedCourseQuery(token));
  const [error, setError] = useState("");
  const course = query.data ?? null;

  async function savePdf() {
    if (!course) return;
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
          {course && (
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
        ) : (
          <>
            <CoursePreview course={course} />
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
