import { useMemo, useState, type FormEvent } from "react";
import { Check, Mail, Newspaper, Pencil, Plus, Search, Send, Trash2, X } from "lucide-react";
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
import {
  useAdminCredentials,
  useDeleteNewsletter,
  useSaveNewsletter,
  useSendNewsletter,
} from "./use-credentials";
import { formatRecordDate, type Newsletter } from "@/lib/credentials";
import "./credentials.css";

type Draft = { id?: string; subject: string; body: string };

const blankDraft: Draft = { subject: "", body: "" };

export function AdminNewslettersPage() {
  const query = useAdminCredentials();
  const save = useSaveNewsletter();
  const send = useSendNewsletter();
  const remove = useDeleteNewsletter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [confirming, setConfirming] = useState<Newsletter | null>(null);
  const [deleting, setDeleting] = useState<Newsletter | null>(null);
  const [search, setSearch] = useState("");

  const newsletters = useMemo(() => query.data?.newsletters ?? [], [query.data]);
  const memberCount = query.data?.members.length ?? 0;
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return newsletters;
    return newsletters.filter((newsletter) =>
      [
        newsletter.subject,
        newsletter.body?.replace(/<[^>]+>/g, " "),
        newsletter.status === "sent" ? "Sent" : "Draft",
        formatRecordDate(newsletter.status === "sent" ? newsletter.sent_at : newsletter.created_at),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [newsletters, search]);

  function show(newsletter?: Newsletter) {
    setError("");
    setReceipt("");
    setDraft(
      newsletter
        ? { id: newsletter.id, subject: newsletter.subject, body: newsletter.body }
        : blankDraft,
    );
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await save.mutateAsync({ id: draft.id, subject: draft.subject.trim(), body: draft.body });
      setOpen(false);
      setReceipt(
        draft.id
          ? "Newsletter draft updated."
          : "Newsletter saved as a draft. Send it when you are ready.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this newsletter.");
    }
  }

  async function confirmSend() {
    if (!confirming) return;
    setError("");
    setReceipt("");
    try {
      const result = await send.mutateAsync(confirming.id);
      setConfirming(null);
      setReceipt(
        result.failed
          ? `The newsletter reached ${result.sent} of ${result.total} members. ${result.failed} could not be delivered — check the email setup.`
          : `The newsletter was emailed to ${result.sent} member${result.sent === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this newsletter.");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setError("");
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this newsletter.");
    }
  }

  return (
    <section className="ng-credentials">
      <div className="ng-cred-head">
        <div>
          <h2>Newsletters</h2>
          <p>
            Write a professional message with the editor, then email it to every approved member.
            Sent newsletters stay readable in their dashboard.
          </p>
        </div>
        <Button className="mp-btn-primary mp-btn-small" onClick={() => show()}>
          <Plus size={14} /> New newsletter
        </Button>
      </div>

      {receipt && (
        <p className="mp-form-success" role="status">
          {receipt}
        </p>
      )}
      {error && !open && !confirming && !deleting && (
        <p className="mp-form-error" role="alert">
          {error}
        </p>
      )}

      {newsletters.length > 0 && (
        <label className="mp-members-search">
          <Search size={16} />
          <input
            aria-label="Search newsletters"
            placeholder="Search newsletters"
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
        <LoadingState label="Loading newsletters" />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : !newsletters.length ? (
        <EmptyState
          icon={Newspaper}
          title="No newsletters yet"
          detail="Write your first newsletter to keep members informed about teaching, events and ministry updates."
          action={
            <Button className="mp-btn-primary" onClick={() => show()}>
              Write the first newsletter
            </Button>
          }
        />
      ) : !filtered.length ? (
        <p className="ng-cred-empty">No newsletters match “{search}”.</p>
      ) : (
        <div className="ng-cred-list">
          {filtered.map((newsletter) => (
            <article
              className={`ng-cred-card ${newsletter.status === "sent" ? "is-sent" : ""}`}
              key={newsletter.id}
            >
              <div className="ng-cred-top">
                <div>
                  <h3 className="ng-cred-title" style={{ marginTop: 0 }}>
                    {newsletter.subject}
                  </h3>
                  <p className="ng-cred-sub">
                    {newsletter.status === "sent"
                      ? `Sent ${formatRecordDate(newsletter.sent_at)} · ${newsletter.recipient_count} member${newsletter.recipient_count === 1 ? "" : "s"} reached`
                      : `Draft saved ${formatRecordDate(newsletter.created_at)}`}
                  </p>
                </div>
                <div className="ng-cred-tags">
                  <span className={`ng-cred-tag ${newsletter.status === "sent" ? "ok" : "wait"}`}>
                    {newsletter.status === "sent" ? "Sent" : "Draft"}
                  </span>
                </div>
              </div>
              <details className="ng-cred-more">
                <summary>Preview the message</summary>
                <div
                  className="ng-cred-text"
                  dangerouslySetInnerHTML={{ __html: newsletter.body }}
                />
              </details>
              <div className="ng-cred-actions">
                {newsletter.status === "draft" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mp-btn-small"
                      onClick={() => show(newsletter)}
                    >
                      <Pencil size={13} /> Edit draft
                    </Button>
                    <Button
                      size="sm"
                      className="mp-btn-primary mp-btn-small"
                      disabled={!memberCount}
                      title={
                        !memberCount
                          ? "No approved members with a verified email yet"
                          : "Send to every approved member"
                      }
                      onClick={() => {
                        setError("");
                        setReceipt("");
                        setConfirming(newsletter);
                      }}
                    >
                      <Send size={13} /> Send to members
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => {
                    setError("");
                    setReceipt("");
                    setDeleting(newsletter);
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
        <DialogContent className="mp-modal-content sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {draft.id ? "Edit newsletter draft" : "Write a newsletter"}
            </DialogTitle>
            <DialogDescription>
              Use the toolbar for headings, emphasis, lists and links. Members receive the message
              by email and can read it in their dashboard.
            </DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={submit}>
            <div className="mp-field">
              <Label htmlFor="newsletter-subject">Subject line</Label>
              <Input
                id="newsletter-subject"
                required
                maxLength={160}
                placeholder="NGABO ministry update"
                value={draft.subject}
                onChange={(event) => setDraft({ ...draft, subject: event.target.value })}
              />
            </div>
            <div className="mp-field">
              <Label htmlFor="newsletter-body">Message</Label>
              <RichTextEditor
                id="newsletter-body"
                label="Message"
                value={draft.body}
                onChange={(body) => setDraft((current) => ({ ...current, body }))}
                placeholder="Write your message to the NGABO community…"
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
                {save.isPending ? "Saving…" : "Save draft"} <Check size={14} />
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
            <DialogTitle className="mp-dialog-title">Send this newsletter?</DialogTitle>
            <DialogDescription>
              <strong>{confirming?.subject}</strong> will be emailed to every approved member with a
              verified email address
              {memberCount ? ` (${memberCount} member${memberCount === 1 ? "" : "s"})` : ""}. A sent
              newsletter cannot be edited or recalled.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p className="mp-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirming(null)}>
              Keep as draft
            </Button>
            <Button
              className="mp-btn-primary"
              disabled={send.isPending}
              onClick={() => void confirmSend()}
            >
              <Mail size={14} /> {send.isPending ? "Sending…" : "Send newsletter"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(value) => {
          if (!value) setDeleting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">Delete this newsletter?</DialogTitle>
            <DialogDescription>
              <strong>{deleting?.subject}</strong> will be removed
              {deleting?.status === "sent"
                ? " from member dashboards. Copies already emailed cannot be recalled."
                : "."}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p className="mp-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep newsletter
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => void confirmDelete()}
            >
              {remove.isPending ? "Deleting…" : "Delete newsletter"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
