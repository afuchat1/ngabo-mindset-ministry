import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileText, Maximize2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LetterDocument } from "./letter-document";
import { letterDateLabel } from "@/lib/letters";
import { letterExcerpt } from "@/lib/letter-shares";
import { sharedLetterQuery } from "@/lib/letter-share.query";
import "./letter-share.css";

// A letter posted in a chat: enough of the letter to recognise it, a full
// preview on demand and the PDF a recipient can keep.
export function LetterShareCard({ token }: { token: string }) {
  const query = useQuery(sharedLetterQuery(token));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const letter = query.data ?? null;

  async function savePdf() {
    if (!letter) return;
    setError("");
    try {
      const { downloadLetterPdf } = await import("@/lib/letter-pdf");
      await downloadLetterPdf(letter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the PDF.");
    }
  }

  return (
    <div className="letter-share-card">
      <p className="letter-share-head">
        <FileText size={13} aria-hidden="true" /> Shared letter
      </p>
      {query.isPending ? (
        <p className="letter-share-muted">Opening the letter…</p>
      ) : query.isError ? (
        <p className="letter-share-muted" role="alert">
          This letter could not be opened.
        </p>
      ) : !letter ? (
        <p className="letter-share-muted">This letter is no longer available.</p>
      ) : (
        <>
          {/* The letter's own text is the way in: tapping it opens the full letter. */}
          <button
            type="button"
            className="letter-share-open"
            aria-label={`Open the shared letter “${letter.subject}”`}
            onClick={() => setOpen(true)}
          >
            <span className="letter-share-subject">{letter.subject}</span>
            <span className="letter-share-meta">
              {letter.recipient} · {letterDateLabel(letter.letter_date)}
            </span>
            <span className="letter-share-excerpt">{letterExcerpt(letter.body)}</span>
          </button>
          {error && (
            <p className="letter-share-error" role="alert">
              {error}
            </p>
          )}
          <div className="letter-share-actions">
            <button type="button" onClick={() => setOpen(true)}>
              <Maximize2 size={13} aria-hidden="true" /> Preview
            </button>
            <button type="button" onClick={() => void savePdf()}>
              <FileDown size={13} aria-hidden="true" /> PDF
            </button>
          </div>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {letter?.subject ?? "Shared letter"}
            </DialogTitle>
            <DialogDescription>
              Shared from the NGABO (MMA) letter desk. Read it here or download the PDF.
            </DialogDescription>
          </DialogHeader>
          <div className="letter-share-preview">{letter && <LetterDocument letter={letter} />}</div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button type="button" className="mp-btn-primary" onClick={() => void savePdf()}>
              <FileDown size={14} /> Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
