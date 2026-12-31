import { useMemo, useState, type FormEvent } from "react";
import { Check, ClipboardList, Plus } from "lucide-react";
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
import { RichTextEditor } from "./rich-text-editor";
import { SearchableSelect } from "@/components/searchable-select";
import { useAdminCredentials, useDeleteCourseReport, useSaveCourseReport } from "./use-credentials";
import { ReportTicketWorkspace, type ReportTicket } from "./report-ticket-chat";
import { memberDisplayName, performanceOptions } from "@/lib/credentials";
import "./credentials.css";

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

export function AdminReportsPage() {
  const query = useAdminCredentials();
  const save = useSaveCourseReport();
  const remove = useDeleteCourseReport();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<ReportTicket | null>(null);

  const reports = useMemo(
    () => (query.data?.reports ?? []) as ReportTicket[],
    [query.data?.reports],
  );
  const members = query.data?.members ?? [];
  const courses = query.data?.courses ?? [];

  function show(report?: ReportTicket) {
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
    <section className="ng-credentials ng-reports">
      <div className="ng-cred-head">
        <div>
          <h2>Report tickets</h2>
          <p>
            Write a member’s progress report after a course. They read it here and answer you in the
            same conversation.
          </p>
        </div>
      </div>

      <ReportTicketWorkspace
        viewer="admin"
        tickets={reports}
        isPending={query.isPending}
        errorMessage={
          query.isError
            ? query.error instanceof Error
              ? query.error.message
              : "Report tickets could not be loaded."
            : undefined
        }
        onRetry={() => void query.refetch()}
        onCompose={() => show()}
        composeLabel="Write a report"
        onEdit={(ticket) => show(ticket)}
        onDelete={(ticket) => {
          setError("");
          setConfirming(ticket);
        }}
      />

      {error && !open && !confirming && (
        <p className="mp-form-error" role="alert">
          {error}
        </p>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {draft.id ? "Edit report ticket" : "Write a report ticket"}
            </DialogTitle>
            <DialogDescription>
              Describe the member’s progress and how they can keep advancing.
            </DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={submit}>
            <div className="mp-form-grid">
              <div className="mp-field">
                <Label htmlFor="report-member">Member</Label>
                <SearchableSelect
                  id="report-member"
                  ariaLabel="Member"
                  placeholder="Choose a member"
                  searchPlaceholder="Search members"
                  className="mp-select"
                  value={draft.user_id}
                  onChange={(value) => setDraft({ ...draft, user_id: value })}
                  options={[
                    { value: "", label: "Choose a member" },
                    ...members.map((member) => ({
                      value: member.user_id,
                      label: `${memberDisplayName(member)} · ${member.email}`,
                      keywords: member.email ?? "",
                    })),
                  ]}
                />
              </div>
              <div className="mp-field">
                <Label htmlFor="report-course">Course</Label>
                <SearchableSelect
                  id="report-course"
                  ariaLabel="Course"
                  placeholder="General progress"
                  searchPlaceholder="Search courses"
                  className="mp-select"
                  value={draft.course_id}
                  onChange={(value) => setDraft({ ...draft, course_id: value })}
                  options={[
                    { value: "", label: "General progress" },
                    ...courses.map((course) => ({ value: course.id, label: course.title })),
                  ]}
                />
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
                <SearchableSelect
                  id="report-performance"
                  ariaLabel="Overall performance"
                  placeholder="Choose performance"
                  searchPlaceholder="Search performance levels"
                  className="mp-select"
                  value={draft.performance}
                  onChange={(value) => setDraft({ ...draft, performance: value })}
                  options={performanceOptions.map((option) => ({ value: option, label: option }))}
                />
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
              {memberDisplayName(confirming?.member ?? null)}’s dashboard, with its conversation.
              This cannot be undone.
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
