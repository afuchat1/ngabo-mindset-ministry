import { useMemo, useState, type FormEvent } from "react";
import { Check, ClipboardList, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, LoadingState, ErrorState } from "./shared";
import { RichTextEditor } from "./rich-text-editor";
import { useAdminCredentials, useDeleteCourseReport, useSaveCourseReport } from "./use-credentials";
import {
  formatRecordDate,
  memberDisplayName,
  performanceOptions,
  type CourseReport,
  type MemberOption,
} from "@/lib/credentials";
import "./credentials.css";

type AdminReport = CourseReport & { member: MemberOption | null; course_title: string | null };

type Draft = {
  id?: string;
  user_id: string;
  course_id: string;
  title: string;
  summary: string;
  body: string;
  performance: string;
};

const blankDraft: Draft = {
  user_id: "",
  course_id: "",
  title: "",
  summary: "",
  body: "",
  performance: "Very good",
};

function initials(member: MemberOption | null) {
  return `${member?.first_name?.[0] ?? "M"}${member?.last_name?.[0] ?? ""}`.toUpperCase();
}

export function AdminReportsPage() {
  const query = useAdminCredentials();
  const save = useSaveCourseReport();
  const remove = useDeleteCourseReport();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<AdminReport | null>(null);
  const [search, setSearch] = useState("");

  const reports = (query.data?.reports ?? []) as AdminReport[];
  const members = query.data?.members ?? [];
  const courses = query.data?.courses ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return reports;
    return reports.filter((report) =>
      [memberDisplayName(report.member), report.member?.email, report.title, report.course_title]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [reports, search]);

  function show(report?: AdminReport) {
    setError("");
    setDraft(
      report
        ? {
            id: report.id,
            user_id: report.user_id,
            course_id: report.course_id ?? "",
            title: report.title,
            summary: report.summary,
            body: report.body,
            performance: report.performance || "Very good",
          }
        : { ...blankDraft, user_id: members[0]?.user_id ?? "" },
    );
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!draft.user_id) {
      setError("Choose the member this report is for.");
      return;
    }
    if (!draft.body.replace(/<[^>]+>/g, "").trim() && !draft.summary.trim()) {
      setError("Write a summary or the full report before saving.");
      return;
    }
    try {
      await save.mutateAsync({
        id: draft.id,
        user_id: draft.user_id,
        course_id: draft.course_id || null,
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        body: draft.body,
        performance: draft.performance,
      });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this report.");
    }
  }

  async function confirmDelete() {
    if (!confirming) return;
    setError("");
    try {
      await remove.mutateAsync(confirming.id);
      setConfirming(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this report.");
    }
  }

  return (
    <section className="ng-credentials">
      <div className="ng-cred-head">
        <div>
          <h2>Performance reports</h2>
          <p>
            Write a member’s progress report after a course and it appears in their dashboard
            straight away.
          </p>
        </div>
        <Button
          className="mp-btn-primary mp-btn-small"
          onClick={() => show()}
          disabled={!members.length}
          title={!members.length ? "Approve a member first" : "Write a report"}
        >
          <Plus size={14} /> Write a report
        </Button>
      </div>

      {reports.length > 0 && (
        <label className="mp-members-search">
          <Search size={16} />
          <input
            aria-label="Search reports"
            placeholder="Search reports"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={14} />
            </button>
          )}
        </label>
      )}

      {query.isPending ? (
        <LoadingState label="Loading performance reports" />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : !reports.length ? (
        <EmptyState
          icon={ClipboardList}
          title="No performance reports yet"
          detail="When a member completes a course, write their report here so they can follow their progress."
          action={
            members.length ? (
              <Button className="mp-btn-primary" onClick={() => show()}>
                Write the first report
              </Button>
            ) : undefined
          }
        />
      ) : !filtered.length ? (
        <p className="ng-cred-empty">No report matches “{search}”.</p>
      ) : (
        <div className="ng-cred-list">
          {filtered.map((report) => (
            <article className="ng-cred-card" key={report.id}>
              <div className="ng-cred-top">
                <div className="ng-cred-person">
                  <span className="ng-cred-avatar" aria-hidden="true">
                    {initials(report.member)}
                  </span>
                  <div>
                    <p className="ng-cred-name">{memberDisplayName(report.member)}</p>
                    <p className="ng-cred-sub">{report.member?.email || "No email on file"}</p>
                  </div>
                </div>
                <div className="ng-cred-tags">
                  {report.performance && (
                    <span className="ng-cred-tag accent">{report.performance}</span>
                  )}
                  <span className="ng-cred-tag">{report.course_title ?? "General progress"}</span>
                  <span className="ng-cred-tag">{formatRecordDate(report.created_at)}</span>
                </div>
              </div>
              <h3 className="ng-cred-title">{report.title}</h3>
              {report.summary && <p className="ng-cred-sub">{report.summary}</p>}
              {report.body && (
                <details className="ng-cred-more">
                  <summary>Read the full report</summary>
                  <div className="ng-cred-text" dangerouslySetInnerHTML={{ __html: report.body }} />
                </details>
              )}
              <div className="ng-cred-actions">
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => show(report)}
                >
                  <Pencil size={13} /> Edit
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => {
                    setError("");
                    setConfirming(report);
                  }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {error && !open && !confirming && (
        <p className="mp-form-error" role="alert">
          {error}
        </p>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {draft.id ? "Edit performance report" : "Write a performance report"}
            </DialogTitle>
            <DialogDescription>
              Describe the member’s progress and how they can keep advancing.
            </DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={submit}>
            <div className="mp-form-grid">
              <div className="mp-field">
                <Label htmlFor="report-member">Member</Label>
                <select
                  id="report-member"
                  className="mp-select"
                  required
                  value={draft.user_id}
                  onChange={(event) => setDraft({ ...draft, user_id: event.target.value })}
                >
                  <option value="">Choose a member</option>
                  {members.map((member) => (
                    <option key={member.user_id} value={member.user_id}>
                      {memberDisplayName(member)} · {member.email}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mp-field">
                <Label htmlFor="report-course">Course</Label>
                <select
                  id="report-course"
                  className="mp-select"
                  value={draft.course_id}
                  onChange={(event) => setDraft({ ...draft, course_id: event.target.value })}
                >
                  <option value="">General progress</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mp-form-grid">
              <div className="mp-field">
                <Label htmlFor="report-title">Report title</Label>
                <Input
                  id="report-title"
                  required
                  maxLength={160}
                  placeholder="Course completion report"
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </div>
              <div className="mp-field">
                <Label htmlFor="report-performance">Overall performance</Label>
                <select
                  id="report-performance"
                  className="mp-select"
                  value={draft.performance}
                  onChange={(event) => setDraft({ ...draft, performance: event.target.value })}
                >
                  {performanceOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mp-field">
              <Label htmlFor="report-summary">Short summary</Label>
              <Textarea
                id="report-summary"
                maxLength={600}
                placeholder="One or two sentences the member sees first."
                value={draft.summary}
                onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
              />
            </div>
            <div className="mp-field">
              <Label htmlFor="report-body">Full report</Label>
              <RichTextEditor
                id="report-body"
                label="Full report"
                value={draft.body}
                onChange={(body) => setDraft((current) => ({ ...current, body }))}
                placeholder="What the member did well, where they grew, and what to focus on next…"
              />
            </div>
            {error && (
              <p className="mp-form-error" role="alert">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button className="mp-btn-primary" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save report"} <Check size={14} />
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(confirming)}
        onOpenChange={(value) => {
          if (!value) setConfirming(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">Delete this report?</DialogTitle>
            <DialogDescription>
              <strong>{confirming?.title}</strong> will be removed from{" "}
              {memberDisplayName(confirming?.member ?? null)}’s dashboard. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p className="mp-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirming(null)}>
              Keep report
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => void confirmDelete()}
            >
              {remove.isPending ? "Deleting…" : "Delete report"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
