import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Maximize2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CoursePreview } from "./course-preview";
import { courseFormatLabel } from "@/lib/course-media";
import { sharedCourseQuery } from "@/lib/course-share.query";
import "./course-studio.css";

// A course posted in a chat or a support ticket: enough of the course to
// recognise it, and the full lesson on demand.
export function CourseShareCard({ token }: { token: string }) {
  const query = useQuery(sharedCourseQuery(token));
  const [open, setOpen] = useState(false);
  const course = query.data ?? null;

  return (
    <div className="course-share-card">
      <p className="course-share-head">
        <BookOpen size={13} aria-hidden="true" /> Shared course
      </p>
      {query.isPending ? (
        <p className="course-share-muted">Opening the course…</p>
      ) : query.isError ? (
        <p className="course-share-muted" role="alert">
          This course could not be opened.
        </p>
      ) : !course ? (
        <p className="course-share-muted">This course is no longer available.</p>
      ) : (
        <button type="button" className="course-share-open" onClick={() => setOpen(true)}>
          {course.banner_url ? (
            <img src={course.banner_url} alt="" loading="lazy" />
          ) : (
            <span className="course-share-open-fallback" aria-hidden="true">
              <BookOpen size={16} />
            </span>
          )}
          <span className="course-share-open-body">
            <strong>{course.title}</strong>
            <span>{courseFormatLabel(course.content_format)} course</span>
          </span>
          <Maximize2 size={14} aria-hidden="true" />
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content course-studio-dialog sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {course?.title ?? "Shared course"}
            </DialogTitle>
            <DialogDescription>Shared with you by the NGABO team.</DialogDescription>
          </DialogHeader>
          {course && <CoursePreview course={course} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
