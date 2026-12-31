import { useMemo, useState, type FormEvent } from "react";
import { Award, Check, Download, Mail, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, ErrorState, LoadingState } from "./shared";
import { RichTextEditor } from "./rich-text-editor";
import { SearchableSelect } from "@/components/searchable-select";
import {
  useAdminCredentials,
  useDeleteCertificate,
  useEmailCertificate,
  useIssueCertificate,
} from "./use-credentials";
import {
  downloadCertificate,
  formatRecordDate,
  memberDisplayName,
  type Certificate,
  type MemberOption,
} from "@/lib/credentials";
import "./credentials.css";

type AdminCertificate = Certificate & { member: MemberOption | null; course_title: string | null };

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kampala" }).format(new Date());
}

function initials(member: MemberOption | null) {
  return `${member?.first_name?.[0] ?? "M"}${member?.last_name?.[0] ?? ""}`.toUpperCase();
}

type Draft = {
  user_id: string;
  course_id: string;
  recipient_name: string;
  course_title: string;
  achievement: string;
  issued_on: string;
  email_message: string;
};

export function AdminCertificatesPage() {
  const query = useAdminCredentials();
  const issue = useIssueCertificate();
  const email = useEmailCertificate();
  const remove = useDeleteCertificate();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({
    user_id: "",
    course_id: "",
    recipient_name: "",
    course_title: "",
    achievement: "",
    issued_on: today(),
    email_message: "",
  });
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [confirming, setConfirming] = useState<AdminCertificate | null>(null);
  const [search, setSearch] = useState("");

  const certificates = useMemo(
    () => (query.data?.certificates ?? []) as AdminCertificate[],
    [query.data],
  );
  const members = query.data?.members ?? [];
  const courses = query.data?.courses ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return certificates;
    return certificates.filter((certificate) =>
      [
        certificate.recipient_name,
        memberDisplayName(certificate.member),
        certificate.member?.email,
        certificate.course_title,
        certificate.achievement,
        certificate.certificate_number,
        formatRecordDate(certificate.issued_on),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [certificates, search]);

  function show() {
    setError("");
    setReceipt("");
    setDraft({
      user_id: members[0]?.user_id ?? "",
      course_id: "",
      recipient_name: members[0] ? memberDisplayName(members[0]) : "",
      course_title: "",
      achievement: "",
      issued_on: today(),
      email_message: "",
    });
    setOpen(true);
  }

  function chooseMember(userId: string) {
    const member = members.find((item) => item.user_id === userId) ?? null;
    setDraft((current) => ({
      ...current,
      user_id: userId,
      recipient_name: member ? memberDisplayName(member) : current.recipient_name,
    }));
  }

  function chooseCourse(courseId: string) {
    const course = courses.find((item) => item.id === courseId) ?? null;
    setDraft((current) => ({
      ...current,
      course_id: courseId,
      course_title: course ? course.title : current.course_title,
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!draft.user_id) {
      setError("Choose the member who earned this certificate.");
      return;
    }
    try {
      await issue.mutateAsync({
        user_id: draft.user_id,
        course_id: draft.course_id || null,
        recipient_name: draft.recipient_name.trim(),
        course_title: draft.course_title.trim(),
        achievement: draft.achievement.trim(),
        issued_on: draft.issued_on,
        email_message: draft.email_message,
      });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not issue this certificate.");
    }
  }

  async function send(certificate: AdminCertificate) {
    setError("");
    setReceipt("");
    try {
      const result = await email.mutateAsync(certificate.id);
      if (result.email.sent) {
        setReceipt(`The certificate was emailed to ${certificate.member?.email ?? "the member"}.`);
      } else {
        setReceipt(
          result.email.reason === "missing_configuration"
            ? "The email could not be sent because platform email is not configured yet."
            : "The email could not be delivered. Check the member’s email address and the email setup.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not email this certificate.");
    }
  }

  async function confirmDelete() {
    if (!confirming) return;
    setError("");
    try {
      await remove.mutateAsync(confirming.id);
      setConfirming(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this certificate.");
    }
  }

  return (
    <section className="ng-credentials">
      <div className="ng-cred-head">
        <div>
          <h2>Certificates</h2>
          <p>
            Issue a certificate when a member finishes a course, then download it as a PDF or email
            it with the PDF attached.
          </p>
        </div>
        <Button
          className="mp-btn-primary mp-btn-small"
          onClick={show}
          disabled={!members.length}
          title={!members.length ? "Approve a member first" : "Issue a certificate"}
        >
          <Plus size={14} /> Issue a certificate
        </Button>
      </div>

      {receipt && (
        <p className="mp-form-success" role="status">
          {receipt}
        </p>
      )}
      {error && !open && !confirming && (
        <p className="mp-form-error" role="alert">
          {error}
        </p>
      )}

      {certificates.length > 0 && (
        <label className="mp-members-search">
          <Search size={16} />
          <input
            aria-label="Search certificates"
            placeholder="Search certificates"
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
        <LoadingState label="Loading certificates" />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : !certificates.length ? (
        <EmptyState
          icon={Award}
          title="No certificates issued yet"
          detail="When a member completes a course, issue their certificate here. Each one gets its own certificate number."
          action={
            members.length ? (
              <Button className="mp-btn-primary" onClick={show}>
                Issue the first certificate
              </Button>
            ) : undefined
          }
        />
      ) : !filtered.length ? (
        <p className="ng-cred-empty">No certificates match “{search}”.</p>
      ) : (
        <div className="ng-cred-list">
          {filtered.map((certificate) => (
            <article className="ng-cred-card" key={certificate.id}>
              <div className="ng-cred-top">
                <div className="ng-cred-person">
                  <span className="ng-cred-avatar" aria-hidden="true">
                    {initials(certificate.member)}
                  </span>
                  <div>
                    <p className="ng-cred-name">{certificate.recipient_name}</p>
                    <p className="ng-cred-sub">{certificate.member?.email || "No email on file"}</p>
                  </div>
                </div>
                <div className="ng-cred-tags">
                  <span className="ng-cred-tag accent">{certificate.certificate_number}</span>
                  <span className="ng-cred-tag">
                    Issued {formatRecordDate(certificate.issued_on)}
                  </span>
                  <span className={`ng-cred-tag ${certificate.emailed_at ? "ok" : "wait"}`}>
                    {certificate.emailed_at ? "Emailed" : "Not emailed"}
                  </span>
                </div>
              </div>
              <h3 className="ng-cred-title">{certificate.course_title}</h3>
              {certificate.achievement && <p className="ng-cred-sub">{certificate.achievement}</p>}
              <div className="ng-cred-actions">
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() =>
                    downloadCertificate({
                      recipientName: certificate.recipient_name,
                      courseTitle: certificate.course_title,
                      achievement: certificate.achievement,
                      certificateNumber: certificate.certificate_number,
                      issuedOn: certificate.issued_on,
                    })
                  }
                >
                  <Download size={13} /> Download PDF
                </Button>
                <Button
                  size="sm"
                  className="mp-btn-primary mp-btn-small"
                  disabled={email.isPending || !certificate.member?.email}
                  onClick={() => void send(certificate)}
                >
                  <Mail size={13} />{" "}
                  {email.isPending
                    ? "Emailing…"
                    : certificate.emailed_at
                      ? "Email again"
                      : "Email certificate"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => {
                    setError("");
                    setReceipt("");
                    setConfirming(certificate);
                  }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">Issue a certificate</DialogTitle>
            <DialogDescription>
              The certificate number is generated automatically when you save.
            </DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={submit}>
            <div className="mp-field">
              <Label htmlFor="certificate-member">Member</Label>
              <SearchableSelect
                id="certificate-member"
                ariaLabel="Member"
                placeholder="Choose a member"
                searchPlaceholder="Search members"
                className="mp-select"
                value={draft.user_id}
                onChange={chooseMember}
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
              <Label htmlFor="certificate-course">Course completed</Label>
              <SearchableSelect
                id="certificate-course"
                ariaLabel="Course completed"
                placeholder="Choose a course"
                searchPlaceholder="Search courses"
                className="mp-select"
                value={draft.course_id}
                onChange={chooseCourse}
                options={[
                  { value: "", label: "Choose a course" },
                  ...courses.map((course) => ({ value: course.id, label: course.title })),
                ]}
              />
            </div>
            <div className="mp-form-grid">
              <div className="mp-field">
                <Label htmlFor="certificate-recipient">Recipient name on the certificate</Label>
                <Input
                  id="certificate-recipient"
                  required
                  maxLength={160}
                  value={draft.recipient_name}
                  onChange={(event) => setDraft({ ...draft, recipient_name: event.target.value })}
                />
              </div>
              <div className="mp-field">
                <Label htmlFor="certificate-issued">Issue date</Label>
                <Input
                  id="certificate-issued"
                  type="date"
                  required
                  value={draft.issued_on}
                  onChange={(event) => setDraft({ ...draft, issued_on: event.target.value })}
                />
              </div>
            </div>
            <div className="mp-field">
              <Label htmlFor="certificate-course-title">
                Course title printed on the certificate
              </Label>
              <Input
                id="certificate-course-title"
                required
                maxLength={160}
                value={draft.course_title}
                onChange={(event) => setDraft({ ...draft, course_title: event.target.value })}
              />
            </div>
            <div className="mp-field">
              <Label htmlFor="certificate-achievement">Achievement line (optional)</Label>
              <Input
                id="certificate-achievement"
                maxLength={120}
                placeholder="Completed with distinction"
                value={draft.achievement}
                onChange={(event) => setDraft({ ...draft, achievement: event.target.value })}
              />
            </div>
            <div className="mp-field">
              <Label htmlFor="certificate-message">Message in the email (optional)</Label>
              <RichTextEditor
                id="certificate-message"
                label="Message in the email"
                value={draft.email_message}
                onChange={(email_message) => setDraft((current) => ({ ...current, email_message }))}
                placeholder="Add a personal word of encouragement to accompany the certificate…"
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
              <Button className="mp-btn-primary" disabled={issue.isPending}>
                {issue.isPending ? "Issuing…" : "Issue certificate"} <Check size={14} />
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
            <DialogTitle className="mp-dialog-title">Delete this certificate?</DialogTitle>
            <DialogDescription>
              Certificate <strong>{confirming?.certificate_number}</strong> will be removed from the
              member’s dashboard. A certificate already emailed to the member cannot be recalled.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p className="mp-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirming(null)}>
              Keep certificate
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => void confirmDelete()}
            >
              {remove.isPending ? "Deleting…" : "Delete certificate"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
