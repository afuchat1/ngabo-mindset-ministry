import { useMemo, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardList,
  Pencil,
  Plus,
  Search,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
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

// Performance is the first thing an administrator scans for, so the badge is
// tinted the same way as the member-side record cards.
const performanceTone: Record<string, string> = {
  Excellent: "ok",
  "Very good": "ok",
  Good: "accent",
  Satisfactory: "accent",
  "Needs improvement": "wait",
};

function performanceTagClass(performance: string) {
  const tone = performanceTone[performance];
  return tone ? `ng-cred-tag ${tone}` : "ng-cred-tag";
}

export function AdminReportsPage() {
  const query = useAdminCredentials();
  const save = useSaveCourseReport();
  const remove = useDeleteCourseReport();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<AdminReport | null>(null);
  const [detail, setDetail] = useState<AdminReport | null>(null);
  const [search, setSearch] = useState("");
  const [performance, setPerformance] = useState("");

  const reports = useMemo(
    () => (query.data?.reports ?? []) as AdminReport[],
    [query.data?.reports],
  );
  const members = query.data?.members ?? [];
  const courses = query.data?.courses ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reports.filter((report) => {
      if (performance && report.performance !== performance) return false;
      if (!term) return true;
      return [
        memberDisplayName(report.member),
        report.member?.email,
        report.title,
        report.course_title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [reports, search, performance]);

  // Overview numbers for the workspace header: how many tickets exist, how many
  // were written this month, and how many members are actually covered.
  const stats = useMemo(() => {
    const now = new Date();
    const thisMonth = reports.filter((report) => {
      const created = new Date(report.created_at);
      if (Number.isNaN(created.getTime())) return false;
      return created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth();
    }).length;
    return {
      total: reports.length,
      thisMonth,
      covered: new Set(reports.map((report) => report.user_id)).size,
    };
  }, [reports]);

  const activeFilters = [
    search.trim() ? `“${search.trim()}”` : "",
    performance ? `the “${performance}” performance` : "",
  ]
    .filter(Boolean)
    .join(" and ");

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

  function openDetail(report: AdminReport) {
    setError("");
    setDetail(report);
  }

  function editFromDetail(report: AdminReport) {
    setDetail(null);
    show(report);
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

      {!query.isPending && !query.isError && (
        <div className="mp-admin-stats">
          <div className="mp-admin-stat">
            <div className="mb-2 flex items-center justify-between">
              <span>Total tickets</span>
              <ClipboardList size={15} />
            </div>
            <strong>{stats.total}</strong>
          </div>
          <div className="mp-admin-stat">
            <div className="mb-2 flex items-center justify-between">
              <span>Written this month</span>
              <CalendarDays size={15} />
            </div>
            <strong>{stats.thisMonth}</strong>
          </div>
          <div className="mp-admin-stat">
            <div className="mb-2 flex items-center justify-between">
              <span>Members covered</span>
              <UsersRound size={15} />
            </div>
            <strong>{stats.covered}</strong>
          </div>
        </div>
      )}

      {reports.length > 0 && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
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
          <div className="w-full sm:w-[190px] sm:shrink-0">
            <select
              aria-label="Filter by performance"
              className="mp-select"
              value={performance}
              onChange={(event) => setPerformance(event.target.value)}
            >
              <option value="">All performance</option>
              {performanceOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {query.isPending ? (
        <LoadingState label="Loading report tickets" />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : !reports.length ? (
        <EmptyState
          icon={ClipboardList}
          title="No report tickets yet"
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
        <p className="ng-cred-empty">
          {activeFilters
            ? `No report matches ${activeFilters}.`
            : "No report matches these filters."}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((report) => (
            <article
              className="ng-cred-card flex cursor-pointer flex-col hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
              key={report.id}
              role="button"
              tabIndex={0}
              aria-label={`Open report ticket: ${report.title}`}
              onClick={() => openDetail(report)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openDetail(report);
                }
              }}
            >
              <div className="ng-cred-top">
                <div className="ng-cred-person">
                  <span className="ng-cred-avatar" aria-hidden="true">
                    {initials(report.member)}
                  </span>
                  <div className="min-w-0">
                    <p className="ng-cred-name">{memberDisplayName(report.member)}</p>
                    <p className="ng-cred-sub break-words">
                      {report.member?.email || "No email on file"}
                    </p>
                  </div>
                </div>
                {report.performance && (
                  <span className={performanceTagClass(report.performance)}>
                    {report.performance}
                  </span>
                )}
              </div>
              <h3 className="ng-cred-title">{report.title}</h3>
              <p className="ng-cred-sub">
                {report.course_title ?? "General progress"} · {formatRecordDate(report.created_at)}
              </p>
              {report.summary && <p className="ng-cred-note line-clamp-2">{report.summary}</p>}
              <div className="mt-auto">
                <div className="ng-cred-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    className="mp-btn-small"
                    onClick={(event) => {
                      event.stopPropagation();
                      show(report);
                    }}
                  >
                    <Pencil size={13} /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mp-btn-small"
                    onClick={(event) => {
                      event.stopPropagation();
                      setError("");
                      setConfirming(report);
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </Button>
                </div>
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

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(value) => {
          if (!value) setDetail(null);
        }}
      >
        <DialogContent className="mp-modal-content sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {detail?.title || "Report ticket"}
            </DialogTitle>
            <DialogDescription>
              {detail
                ? `${memberDisplayName(detail.member)} · ${
                    detail.course_title ?? "General progress"
                  } · ${formatRecordDate(detail.created_at)}`
                : "Read the full progress report."}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="grid gap-3">
              <div className="ng-cred-person">
                <span className="ng-cred-avatar" aria-hidden="true">
                  {initials(detail.member)}
                </span>
                <div className="min-w-0">
                  <p className="ng-cred-name">{memberDisplayName(detail.member)}</p>
                  <p className="ng-cred-sub break-words">
                    {detail.member?.email || "No email on file"}
                  </p>
                </div>
              </div>
              <div className="ng-cred-tags">
                {detail.performance && (
                  <span className={performanceTagClass(detail.performance)}>
                    {detail.performance}
                  </span>
                )}
                <span className="ng-cred-tag">{detail.course_title ?? "General progress"}</span>
                <span className="ng-cred-tag">{formatRecordDate(detail.created_at)}</span>
              </div>
              {detail.summary && <p className="ng-cred-note">{detail.summary}</p>}
              {detail.body ? (
                <div className="ng-cred-text" dangerouslySetInnerHTML={{ __html: detail.body }} />
              ) : (
                <p className="ng-cred-sub">This report has no full text yet.</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-[13px] text-muted-foreground">
                <span className="font-semibold">Also in the app</span>
                <Link
                  to="/admin/$section"
                  params={{ section: "support" }}
                  onClick={() => setDetail(null)}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Support tickets <ArrowUpRight size={13} />
                </Link>
                <Link
                  to="/admin/$section"
                  params={{ section: "letters" }}
                  onClick={() => setDetail(null)}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Letters <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setDetail(null)}>
              Close
            </Button>
            <Button
              className="mp-btn-primary"
              onClick={() => {
                if (detail) editFromDetail(detail);
              }}
            >
              <Pencil size={14} /> Edit
            </Button>
          </div>
        </DialogContent>
      </Dialog>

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
