import { useState, type FormEvent } from "react";
import { Pencil, PiggyBank, Target } from "lucide-react";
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
import {
  formatAmount,
  formatEntryDate,
  formatUgx,
  savingsProgress,
  type SavingsGoal,
  type SavingsGoalInput,
} from "@/lib/finance";

type FinanceSavingsGoalProps = {
  goal: SavingsGoal | null;
  onSave: (values: SavingsGoalInput) => Promise<void>;
};

/** What the team is setting money aside for, and a one-line way to add to it. */
export function FinanceSavingsGoal({ goal, onSave }: FinanceSavingsGoalProps) {
  const [editing, setEditing] = useState(false);
  const [deposit, setDeposit] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const { target, saved, share, remaining } = savingsProgress(goal);

  async function addToSavings(event: FormEvent) {
    event.preventDefault();
    if (!goal) return;
    const amount = Number(deposit.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount above zero.");
      return;
    }
    setError("");
    setAdding(true);
    try {
      await onSave({
        title: goal.title,
        target_amount: target,
        saved_amount: saved + amount,
        target_date: goal.target_date,
      });
      setDeposit("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add to the savings goal.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <article className="fin-goal" aria-labelledby="fin-goal-heading">
      <div className="fin-goal-head">
        <span className="fin-goal-label">
          <PiggyBank size={16} aria-hidden="true" /> Savings goal
        </span>
        {goal && (
          <Button
            variant="ghost"
            size="icon"
            className="fin-icon-button"
            aria-label="Edit savings goal"
            title="Edit savings goal"
            onClick={() => setEditing(true)}
          >
            <Pencil />
          </Button>
        )}
      </div>

      {goal ? (
        <>
          <h3 id="fin-goal-heading">{goal.title}</h3>
          <p className="fin-goal-figure">
            <strong>{formatAmount(saved)}</strong>
            <span>of {formatUgx(target)}</span>
          </p>
          <div
            className="fin-goal-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={share}
            aria-label={`${share}% of the savings goal saved`}
          >
            <span style={{ width: `${share}%` }} />
          </div>
          <p className="fin-goal-meta">
            {remaining > 0 ? `${formatUgx(remaining)} to go` : "Goal reached"}
            {goal.target_date ? ` · ${formatEntryDate(goal.target_date)}` : ""}
          </p>
          <form className="fin-goal-add" onSubmit={addToSavings}>
            <Input
              aria-label="Amount to add to savings"
              inputMode="decimal"
              placeholder="Amount"
              value={deposit}
              onChange={(event) => setDeposit(event.target.value)}
            />
            <Button type="submit" disabled={adding}>
              {adding ? "Adding…" : "Add"}
            </Button>
          </form>
          {error && <p className="fin-error">{error}</p>}
        </>
      ) : (
        <>
          <h3 id="fin-goal-heading">No savings goal yet</h3>
          <Button className="fin-goal-set" onClick={() => setEditing(true)}>
            <Target /> Set a goal
          </Button>
        </>
      )}

      <Dialog
        open={editing}
        onOpenChange={(value) => {
          if (!value) setEditing(false);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Savings goal</DialogTitle>
            <DialogDescription className="sr-only">
              Name what the team is saving for and how much is needed.
            </DialogDescription>
          </DialogHeader>
          <SavingsGoalForm
            goal={goal}
            onSave={async (values) => {
              await onSave(values);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </DialogContent>
      </Dialog>
    </article>
  );
}

type SavingsGoalFormProps = {
  goal: SavingsGoal | null;
  onSave: (values: SavingsGoalInput) => Promise<void>;
  onCancel: () => void;
};

function SavingsGoalForm({ goal, onSave, onCancel }: SavingsGoalFormProps) {
  const { target, saved } = savingsProgress(goal);
  const [title, setTitle] = useState(goal?.title ?? "");
  const [targetAmount, setTargetAmount] = useState(target > 0 ? String(target) : "");
  const [savedAmount, setSavedAmount] = useState(String(saved));
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsedTarget = Number(targetAmount.replace(/,/g, ""));
    const parsedSaved = Number(savedAmount.replace(/,/g, "") || "0");
    if (!title.trim()) return setError("Name the goal.");
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0)
      return setError("Enter a target above zero.");
    if (!Number.isFinite(parsedSaved) || parsedSaved < 0)
      return setError("Enter what has been saved so far.");
    setError("");
    setBusy(true);
    try {
      await onSave({
        title: title.trim(),
        target_amount: parsedTarget,
        saved_amount: parsedSaved,
        target_date: targetDate || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the savings goal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="fin-form fin-form--dialog" onSubmit={submit}>
      <div className="fin-field">
        <Label htmlFor="fin-goal-title">What are you saving for?</Label>
        <Input
          id="fin-goal-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="New ministry van"
          maxLength={120}
        />
      </div>
      <div className="fin-row-fields">
        <div className="fin-field">
          <Label htmlFor="fin-goal-target">Target (UGX)</Label>
          <Input
            id="fin-goal-target"
            inputMode="decimal"
            value={targetAmount}
            onChange={(event) => setTargetAmount(event.target.value)}
            placeholder="5000000"
          />
        </div>
        <div className="fin-field">
          <Label htmlFor="fin-goal-saved">Saved so far (UGX)</Label>
          <Input
            id="fin-goal-saved"
            inputMode="decimal"
            value={savedAmount}
            onChange={(event) => setSavedAmount(event.target.value)}
            placeholder="0"
          />
        </div>
      </div>
      <div className="fin-field">
        <Label htmlFor="fin-goal-date">Target date (optional)</Label>
        <Input
          id="fin-goal-date"
          type="date"
          value={targetDate}
          onChange={(event) => setTargetDate(event.target.value)}
        />
      </div>
      {error && <p className="fin-error">{error}</p>}
      <div className="fin-form-actions">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save goal"}
        </Button>
      </div>
    </form>
  );
}
