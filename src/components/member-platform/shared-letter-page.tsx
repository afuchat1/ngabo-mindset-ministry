import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown } from "lucide-react";
import { LetterDocument } from "./letter-document";
import { letterOrg } from "@/lib/letters";
import { sharedLetterQuery } from "@/lib/letter-share.query";
import "./letter-share.css";

// The page a shared link opens. It needs no account: the token in the address
// is the whole permission, and the database returns nothing once it is revoked.
export function SharedLetterPage({ token }: { token: string }) {
  const query = useQuery(sharedLetterQuery(token));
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
    <main className="share-letter-page">
      <div className="share-letter-inner">
        <header className="share-letter-bar">
          <div>
            <p className="share-letter-org">{letterOrg.name}</p>
            <p className="share-letter-note">Shared letter</p>
          </div>
          {letter && (
            <button type="button" className="share-letter-download" onClick={() => void savePdf()}>
              <FileDown size={15} aria-hidden="true" /> Download PDF
            </button>
          )}
        </header>

        {query.isPending ? (
          <p className="share-letter-state">Opening the letter…</p>
        ) : query.isError ? (
          <p className="share-letter-state" role="alert">
            This letter could not be opened. Check the link and try again.
          </p>
        ) : !letter ? (
          <div className="share-letter-state">
            <h1>This letter is not available</h1>
            <p>
              The link may have been withdrawn, or it was never valid. Ask the sender for a new one.
            </p>
          </div>
        ) : (
          <>
            <div className="share-letter-sheet">
              <LetterDocument letter={letter} />
            </div>
            {error && (
              <p className="letter-share-error" role="alert">
                {error}
              </p>
            )}
            <p className="share-letter-foot">
              Shared by {letterOrg.name} · {letterOrg.website}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
