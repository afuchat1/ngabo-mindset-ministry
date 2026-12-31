import { useState, type FormEvent } from "react";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CourseComment } from "@/lib/member-platform";
import { useAddCourseComment, useCourseComments, useDeleteCourseComment } from "./use-platform";
import "./course-studio.css";

function commentDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** The member discussion attached to one course. Only joined members can read or post. */
export function CourseComments({ courseId }: { courseId: string }) {
  const query = useCourseComments(courseId);
  const add = useAddCourseComment();
  const remove = useDeleteCourseComment();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const comments = (query.data ?? []) as CourseComment[];

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    setError("");
    try {
      await add.mutateAsync({ course_id: courseId, body: text });
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post your comment.");
    }
  }

  async function deleteComment(commentId: string) {
    setError("");
    try {
      await remove.mutateAsync(commentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this comment.");
    }
  }

  return (
    <section className="course-comments" aria-label="Course comments">
      <h2 className="course-comments-title">
        <MessageCircle size={15} aria-hidden="true" /> Comments
      </h2>
      {query.isPending ? (
        <p className="course-comments-muted">Loading comments…</p>
      ) : query.isError ? (
        <p className="course-comments-muted" role="alert">
          Comments could not be loaded.
        </p>
      ) : comments.length === 0 ? (
        <p className="course-comments-muted">No comments yet. Start the discussion.</p>
      ) : (
        <ul className="course-comment-list">
          {comments.map((comment) => (
            <li className="course-comment" key={comment.id}>
              <div className="course-comment-head">
                <strong>{comment.author_name}</strong>
                <span>{commentDate(comment.created_at)}</span>
                {comment.can_delete && (
                  <button
                    type="button"
                    className="course-comment-delete"
                    aria-label={`Delete comment by ${comment.author_name}`}
                    title="Delete comment"
                    onClick={() => void deleteComment(comment.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <p>{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form className="course-comment-form" onSubmit={submit}>
        <label className="sr-only" htmlFor={`course-comment-${courseId}`}>
          Write a comment
        </label>
        <Textarea
          id={`course-comment-${courseId}`}
          rows={2}
          maxLength={2000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Share a thought or ask a question…"
        />
        <Button
          type="submit"
          size="sm"
          className="mp-btn-primary mp-btn-small"
          disabled={!body.trim() || add.isPending}
        >
          {add.isPending ? "Posting…" : "Post comment"} <Send size={13} />
        </Button>
      </form>
      {error && (
        <p className="mp-form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
