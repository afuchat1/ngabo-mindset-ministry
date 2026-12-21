import { useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, Check } from "lucide-react";
import { ZodError } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  categorySuggestions,
  financeEntrySchema,
  kampalaToday,
  type FinanceEntry,
  type FinanceEntryInput,
  type FinanceKind,
} from "@/lib/finance";

type FinanceDraft = {
  kind: FinanceKind;
  amount: string;
  category: string;
  source: string;
  occurred_on: string;
  note: string;
};

function blankFinanceDraft(kind: FinanceKind = "expense"): FinanceDraft {
  return {
    kind,
    amount: "",
    category: "",
    source: "",
    occurred_on: kampalaToday(),
    note: "",
  };
}

function draftFromEntry(entry: FinanceEntry): FinanceDraft {
  return {
    kind: entry.kind === "income" ? "income" : "expense",
    amount: String(entry.amount),
    category: entry.category,
    source: entry.source,
    occurred_on: entry.occurred_on,
    note: entry.note,
  };
}

function firstMessage(error: unknown) {
  if (error instanceof ZodError)
    return error.issues[0]?.message ?? "Check the details and try again.";
  return error instanceof Error ? error.message : "Could not save the entry.";
}

type FinanceEntryFormProps = {
  /** An existing entry turns the form into its editor. */
  entry?: FinanceEntry | null;
  submitLabel: string;
  onSubmit: (values: FinanceEntryInput) => Promise<void>;
  onDone?: () => void;
  onCancel?: () => void;
  variant?: "inline" | "dialog";
};

/**
 * One form for both ways into the ledger: the composer on the page records a new
 * transaction, and the same fields edit an existing one in a dialog.
 */
export function FinanceEntryForm({
  entry = null,
  submitLabel,
  onSubmit,
  onDone,
  onCancel,
  variant = "inline",
}: FinanceEntryFormProps) {
  const [draft, setDraft] = useState<FinanceDraft>(() =>
    entry ? draftFromEntry(entry) : blankFinanceDraft(),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function setKind(kind: FinanceKind) {
    setDraft((current) => ({
      ...current,
      kind,
      // A quick pick from the other side would not describe this one.
      category: categorySuggestions(kind).includes(current.category) ? current.category : "",
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const values = financeEntrySchema.parse({
        ...(entry ? { id: entry.id } : {}),
        kind: draft.kind,
        category: draft.category,
        source: draft.source,
        amount: draft.amount.trim() === "" ? Number.NaN : Number(draft.amount),
        occurred_on: draft.occurred_on,
        note: draft.note,
      });
      await onSubmit(values);
      if (variant === "inline") setDraft(blankFinanceDraft(draft.kind));
      onDone?.();
    } catch (err) {
      setError(firstMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const suggestions = categorySuggestions(draft.kind);

  return (
    <form className={`fin-form fin-form--${variant}`} onSubmit={submit}>
      {variant === "inline" && (
        <div className="fin-form-head">
          <h3>Record a transaction</h3>
          <p>Put money that came in or went out into the category it belongs to.</p>
        </div>
      )}

      <div className="fin-kind" role="group" aria-label="Money in or money out">
        {(["expense", "income"] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            className="fin-kind-option"
            data-kind={kind}
            aria-pressed={draft.kind === kind}
            onClick={() => setKind(kind)}
          >
            {kind === "income" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
            {kind === "income" ? "Money in" : "Money out"}
          </button>
        ))}
      </div>

      <div className="fin-amount">
        <Label htmlFor="fin-amount">Amount</Label>
        <div className="fin-amount-field">
          <span aria-hidden="true">UGX</span>
          <input
            id="fin-amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            required
            placeholder="0"
            value={draft.amount}
            onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
          />
        </div>
      </div>

      <div className="fin-field">
        <Label htmlFor="fin-category">Category</Label>
        <ul className="fin-chips">
          {suggestions.map((category) => {
            const active = draft.category === category;
            return (
              <li key={category}>
                <button
                  type="button"
                  className="fin-chip"
                  aria-pressed={active}
                  onClick={() => setDraft({ ...draft, category: active ? "" : category })}
                >
                  {active && <Check size={13} aria-hidden="true" />}
                  {category}
                </button>
              </li>
            );
          })}
        </ul>
        <Input
          id="fin-category"
          required
          maxLength={80}
          placeholder="Or type your own category"
          value={draft.category}
          onChange={(event) => setDraft({ ...draft, category: event.target.value })}
        />
      </div>

      <div className="fin-field">
        <Label htmlFor="fin-source">
          {draft.kind === "income" ? "Where it came from" : "What it paid for"}
        </Label>
        <Input
          id="fin-source"
          maxLength={160}
          placeholder={
            draft.kind === "income" ? "e.g. Sunday offering" : "e.g. Transport to Gulu outreach"
          }
          value={draft.source}
          onChange={(event) => setDraft({ ...draft, source: event.target.value })}
        />
      </div>

      <div className="fin-row-fields">
        <div className="fin-field">
          <Label htmlFor="fin-date">Date</Label>
          <Input
            id="fin-date"
            type="date"
            required
            value={draft.occurred_on}
            onChange={(event) => setDraft({ ...draft, occurred_on: event.target.value })}
          />
        </div>
        <div className="fin-field fin-field--note">
          <Label htmlFor="fin-note">Note (optional)</Label>
          <Textarea
            id="fin-note"
            maxLength={1000}
            rows={2}
            value={draft.note}
            onChange={(event) => setDraft({ ...draft, note: event.target.value })}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="fin-error">
          {error}
        </p>
      )}

      <div className="fin-form-actions">
        {onCancel && (
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button className="fin-submit" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
