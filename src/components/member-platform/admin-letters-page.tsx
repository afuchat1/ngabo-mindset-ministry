import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Copy,
  Mail,
  PenLine,
  Plus,
  Printer,
  Search,
  Send,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, ErrorState, LoadingState } from "./shared";
import { RichTextEditor } from "./rich-text-editor";
import { LetterDocument } from "./letter-document";
import { LetterShareDialog } from "./letter-share-dialog";
import { SignaturePad } from "./signature-pad";
import { adminProfileQuery } from "@/components/member-platform/dashboard-queries";
import { deleteLetter, getAdminLetters, saveLetter, sendLetter } from "@/lib/letters.functions";
import {
  blankLetter,
  letterDateLabel,
  letterSearchText,
  letterSigners,
  type Letter,
  type LetterFields,
  type LetterSignature,
  type LetterSignatures,
} from "@/lib/letters";
import { formatRecordDate } from "@/lib/credentials";
import "./credentials.css";
import "./letters.css";

const letterKeys = ["admin-letters"] as const;

type Draft = LetterFields & { id?: string | undefined; status?: Letter["status"] | undefined };

function toDraft(letter: Letter, fallbackSigner = ""): Draft {
  return {
    id: letter.id,
    status: letter.status,
    recipient: letter.recipient,
    subject: letter.subject,
    body: letter.body,
    closing: letter.closing,
    signers: letter.signers.trim() || fallbackSigner,
    signer_role: letter.signer_role,
    letter_date: letter.letter_date,
    signatures: letter.signatures ?? {},
  };
}

export function AdminLettersPage() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: letterKeys,
    queryFn: () => getAdminLetters(),
    refetchInterval: 30000,
  });
  const invalidate = () => client.invalidateQueries({ queryKey: letterKeys });
  const save = useMutation({
    mutationFn: (input: LetterFields & { id?: string }) => saveLetter({ data: input }),
    onSuccess: invalidate,
  });
  const send = useMutation({
    mutationFn: (input: { id: string; to: string }) => sendLetter({ data: input }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteLetter({ data: { id } }),
    onSuccess: invalidate,
  });

  const profileQuery = useQuery(adminProfileQuery);
  const defaultSigner = (() => {
    const data = profileQuery.data as
      | {
          user?: { user_metadata?: Record<string, unknown> } | null;
          profile?: { first_name?: string | null; last_name?: string | null } | null;
        }
      | undefined;
    const profile = data?.profile;
    const metadata = data?.user?.user_metadata ?? {};
    return (
      [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim() ||
      String(metadata['full_name'] ?? metadata['name'] ?? "").trim()
    );
  })();

  const [draft, setDraft] = useState<Draft | null>(null);
  // If a letter was opened before the account name loaded, fill the signer so
  // the hand-drawing signature box appears right away.
  const filledDefaultSigner = useRef(false);
  useEffect(() => {
    if (!defaultSigner || filledDefaultSigner.current) return;
    filledDefaultSigner.current = true;
    setDraft((current) =>
      current && !current.signers.trim() ? { ...current, signers: defaultSigner } : current,
    );
  }, [defaultSigner]);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [sendOpen, setSendOpen] = useState(false);
  const [sendTo, setSendTo] = useState("");
  const [deleting, setDeleting] = useState<Letter | null>(null);
  const [sharing, setSharing] = useState<(LetterFields & { id: string }) | null>(null);
  const [search, setSearch] = useState("");

  const saved = query.data ?? [];
  const term = search.trim().toLowerCase();
  // Many letters pile up over time, so the list is searched rather than
  // scrolled: subject, recipient, letter text, signatures and date all match.
  const letters = term ? saved.filter((letter) => letterSearchText(letter).includes(term)) : saved;
  const readOnly = draft?.status === "sent";

  function startNew(source?: LetterFields) {
    setError("");
    setReceipt("");
    setDraft(
      source
        ? {
            recipient: source.recipient,
            subject: source.subject,
            body: source.body,
            closing: source.closing,
            signers: source.signers.trim() || defaultSigner,
            signer_role: source.signer_role,
            letter_date: source.letter_date,
            signatures: source.signatures ?? {},
          }
        : { ...blankLetter, signers: defaultSigner, signatures: {} },
    );
  }

  function openShare(source: Draft) {
    if (!source.id) return;
    setSharing({
      id: source.id,
      recipient: source.recipient,
      subject: source.subject,
      body: source.body,
      closing: source.closing,
      signers: source.signers,
      signer_role: source.signer_role,
      letter_date: source.letter_date,
      signatures: source.signatures ?? {},
    });
  }

  function payload(source: Draft) {
    return {
      ...(source.id ? { id: source.id } : {}),
      recipient: source.recipient,
      subject: source.subject,
      body: source.body,
      closing: source.closing,
      signers: source.signers,
      signer_role: source.signer_role,
      letter_date: source.letter_date,
      signatures: source.signatures ?? {},
    };
  }

  function setSigners(value: string) {
    setDraft((current) => {
      if (!current) return current;
      // Signatures belong to the signer they were drawn for, so removing a
      // signer also removes their signature.
      const names = new Set(letterSigners(value));
      const signatures = Object.fromEntries(
        Object.entries(current.signatures ?? {}).filter(([name]) => names.has(name)),
      ) as LetterSignatures;
      return { ...current, signers: value, signatures };
    });
  }

  function setSignature(name: string, signature: LetterSignature | null) {
    setDraft((current) => {
      if (!current) return current;
      const signatures = { ...(current.signatures ?? {}) };
      if (signature) signatures[name] = signature;
      else delete signatures[name];
      return { ...current, signatures };
    });
  }

  async function persist(source: Draft) {
    const saved = await save.mutateAsync(payload(source));
    setDraft(toDraft(saved));
    return saved;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    try {
      await persist(draft);
      setReceipt(draft.id ? "Letter updated." : "Letter saved as a draft.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this letter.");
    }
  }

  async function confirmSend(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    try {
      const saved = await persist(draft);
      await send.mutateAsync({ id: saved.id, to: sendTo.trim() });
      setSendOpen(false);
      setSendTo("");
      setDraft(null);
      setReceipt(`The letter was emailed to ${sendTo.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this letter.");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setError("");
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this letter.");
    }
  }

  if (draft) {
    return (
      <section className="ng-letters">
        <div className="ng-letters-bar">
          <div className="ng-letters-bar-title">
            <Button
              variant="outline"
              size="sm"
              className="mp-btn-small"
              onClick={() => {
                setDraft(null);
                setError("");
              }}
            >
              <ArrowLeft size={14} /> Letters
            </Button>
            <h2>{readOnly ? "Sent letter" : draft.id ? "Edit letter" : "New letter"}</h2>
          </div>
          <div className="ng-letters-bar-actions">
            {!readOnly && (
              <Button
                variant="outline"
                size="sm"
                className="mp-btn-small"
                onClick={() => startNew()}
              >
                <Plus size={14} /> New letter
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="mp-btn-small"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Print
            </Button>
            {draft.id && (
              <Button
                variant="outline"
                size="sm"
                className="mp-btn-small"
                onClick={() => openShare(draft)}
              >
                <Share2 size={14} /> Share
              </Button>
            )}
            {readOnly ? (
              <Button
                size="sm"
                className="mp-btn-primary mp-btn-small"
                onClick={() => startNew(draft)}
              >
                <Copy size={14} /> Duplicate
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="mp-btn-small"
                  onClick={() => {
                    setError("");
                    setSendOpen(true);
                  }}
                >
                  <Send size={14} /> Send
                </Button>
                <Button
                  type="submit"
                  form="ng-letter-form"
                  size="sm"
                  className="mp-btn-primary mp-btn-small"
                  disabled={save.isPending}
                >
                  {save.isPending ? "Saving…" : draft.id ? "Update letter" : "Save draft"}
                </Button>
              </>
            )}
          </div>
        </div>

        {receipt && (
          <p className="mp-form-success" role="status">
            {receipt}
          </p>
        )}
        {error && !sendOpen && (
          <p className="mp-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="ng-letters-grid">
          <form id="ng-letter-form" className="ng-letters-form" onSubmit={submit}>
            <div className="ng-letters-row">
              <div className="mp-field">
                <Label htmlFor="letter-date">Date</Label>
                <Input
                  id="letter-date"
                  type="date"
                  required
                  disabled={readOnly}
                  value={draft.letter_date}
                  onChange={(event) => setDraft({ ...draft, letter_date: event.target.value })}
                />
              </div>
              <div className="mp-field">
                <Label htmlFor="letter-signers">Signer names</Label>
                <Input
                  id="letter-signers"
                  disabled={readOnly}
                  maxLength={300}
                  placeholder="Barbara Ntege, Rebecca Tekyala"
                  value={draft.signers}
                  onChange={(event) => setSigners(event.target.value)}
                />
                <p className="ng-sig-hint">
                  Separate names with commas — each signer gets a box below to sign by hand.
                </p>
              </div>
            </div>
            {!readOnly && (
              <div className="mp-field">
                <Label>Signatures (draw by hand or type)</Label>
                {letterSigners(draft.signers).length > 0 ? (
                  <div className="ng-sig-list">
                    {letterSigners(draft.signers).map((name) => (
                      <SignaturePad
                        key={name}
                        name={name}
                        value={draft.signatures?.[name] ?? null}
                        onChange={(signature) => setSignature(name, signature)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="ng-sig-empty">
                    <PenLine size={18} aria-hidden="true" />
                    <p>
                      Enter the signer names above, then draw each signature here with your finger
                      or mouse.
                    </p>
                  </div>
                )}
              </div>
            )}
            <div className="mp-field">
              <Label htmlFor="letter-recipient">Addressed to</Label>
              <textarea
                id="letter-recipient"
                className="mp-textarea"
                required
                disabled={readOnly}
                rows={2}
                maxLength={400}
                placeholder="To whom it may concern"
                value={draft.recipient}
                onChange={(event) => setDraft({ ...draft, recipient: event.target.value })}
              />
            </div>
            <div className="mp-field">
              <Label htmlFor="letter-subject">Subject</Label>
              <Input
                id="letter-subject"
                required
                disabled={readOnly}
                maxLength={200}
                placeholder="Official send-off: Apostle Alex Ngabo — USA ministry visit"
                value={draft.subject}
                onChange={(event) => setDraft({ ...draft, subject: event.target.value })}
              />
            </div>
            {readOnly ? (
              <div className="mp-field">
                <Label>Letter body</Label>
                <div className="ng-cred-text" dangerouslySetInnerHTML={{ __html: draft.body }} />
              </div>
            ) : (
              <RichTextEditor
                id="letter-body"
                label="Letter body"
                value={draft.body}
                onChange={(body) =>
                  setDraft((current) => (current ? { ...current, body } : current))
                }
                placeholder="Write the letter…"
              />
            )}
            <div className="mp-field">
              <Label htmlFor="letter-closing">Sign-off</Label>
              <Input
                id="letter-closing"
                disabled={readOnly}
                maxLength={160}
                placeholder="With gratitude and blessings,"
                value={draft.closing}
                onChange={(event) => setDraft({ ...draft, closing: event.target.value })}
              />
            </div>
            <div className="mp-field">
              <Label htmlFor="letter-signer-role">Signatory role</Label>
              <Input
                id="letter-signer-role"
                disabled={readOnly}
                maxLength={240}
                placeholder="For and on behalf of NGABO (MMA) Network and Ministries"
                value={draft.signer_role}
                onChange={(event) => setDraft({ ...draft, signer_role: event.target.value })}
              />
            </div>
          </form>

          <div className="ng-letters-preview">
            <p className="ng-letters-preview-label">Letter preview</p>
            <LetterDocument letter={draft} />
          </div>
        </div>

        <Dialog open={sendOpen} onOpenChange={setSendOpen}>
          <DialogContent className="mp-modal-content sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="mp-dialog-title">Send this letter</DialogTitle>
              <DialogDescription>
                The letter is emailed on NGABO letterhead with the letterhead, signature block and
                contact footer.
              </DialogDescription>
            </DialogHeader>
            <form className="mp-form-stack" onSubmit={confirmSend}>
              <div className="mp-field">
                <Label htmlFor="letter-send-to">Recipient email</Label>
                <Input
                  id="letter-send-to"
                  type="email"
                  required
                  autoFocus
                  maxLength={320}
                  placeholder="name@example.com"
                  value={sendTo}
                  onChange={(event) => setSendTo(event.target.value)}
                />
              </div>
              {error && (
                <p className="mp-form-error" role="alert">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSendOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="mp-btn-primary" disabled={send.isPending}>
                  {send.isPending ? "Sending…" : "Send letter"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {sharing && (
          <LetterShareDialog
            letter={sharing}
            open
            onOpenChange={(open) => !open && setSharing(null)}
          />
        )}
      </section>
    );
  }

  return (
    <section className="ng-letters">
      <div className="ng-cred-head">
        <div>
          <h2>Letters</h2>
          <p>Write a letter on NGABO letterhead, then print it or email it to a recipient.</p>
        </div>
        <Button className="mp-btn-primary mp-btn-small" onClick={() => startNew()}>
          <Plus size={14} /> New letter
        </Button>
      </div>

      {receipt && (
        <p className="mp-form-success" role="status">
          {receipt}
        </p>
      )}
      {error && (
        <p className="mp-form-error" role="alert">
          {error}
        </p>
      )}

      {query.isPending ? (
        <LoadingState label="Loading letters" />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : !saved.length ? (
        <EmptyState
          icon={Mail}
          title="No letters yet"
          detail="Write your first letter — official notices, recommendations and ministry correspondence go out on the NGABO letterhead."
          action={
            <Button className="mp-btn-primary" onClick={() => startNew()}>
              Write the first letter
            </Button>
          }
        />
      ) : (
        <div className="ng-letters-search">
          <Search size={16} aria-hidden="true" className="ng-letters-search-icon" />
          <Input
            type="search"
            aria-label="Search letters"
            placeholder="Search letters by subject, recipient or text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="ng-letters-search-clear"
              aria-label="Clear search"
              onClick={() => setSearch("")}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {saved.length > 0 && !letters.length && (
        <p className="ng-letters-no-match" role="status">
          No letters match “{search.trim()}”.
        </p>
      )}

      {letters.length > 0 && (
        <div className="ng-cred-list">
          {letters.map((letter) => (
            <article
              className={`ng-cred-card ${letter.status === "sent" ? "is-sent" : ""}`}
              key={letter.id}
            >
              <div className="ng-cred-top">
                <div>
                  <h3 className="ng-cred-title" style={{ marginTop: 0 }}>
                    {letter.subject}
                  </h3>
                  <p className="ng-cred-sub">
                    {letter.recipient} · {letterDateLabel(letter.letter_date)}
                  </p>
                  {letter.status === "sent" && letter.sent_to && (
                    <p className="ng-cred-sub">
                      Emailed to {letter.sent_to} on {formatRecordDate(letter.sent_at)}
                    </p>
                  )}
                </div>
                <div className="ng-cred-tags">
                  <span className={`ng-cred-tag ${letter.status === "sent" ? "ok" : "wait"}`}>
                    {letter.status === "sent" ? "Sent" : "Draft"}
                  </span>
                </div>
              </div>
              <div className="ng-cred-actions">
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => {
                    setError("");
                    setReceipt("");
                    setDraft(toDraft(letter, defaultSigner));
                  }}
                >
                  <PenLine size={13} /> {letter.status === "sent" ? "View" : "Edit"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => openShare(letter)}
                >
                  <Share2 size={13} /> Share
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => startNew(toDraft(letter))}
                >
                  <Copy size={13} /> Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="mp-btn-small"
                  onClick={() => {
                    setError("");
                    setDeleting(letter);
                  }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="mp-modal-content sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">Delete this letter?</DialogTitle>
            <DialogDescription>
              “{deleting?.subject}” will be removed from the workspace. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p className="mp-form-error" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="mp-btn-primary"
              disabled={remove.isPending}
              onClick={() => void confirmDelete()}
            >
              {remove.isPending ? "Deleting…" : "Delete letter"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {sharing && (
        <LetterShareDialog
          letter={sharing}
          open
          onOpenChange={(open) => !open && setSharing(null)}
        />
      )}
    </section>
  );
}
