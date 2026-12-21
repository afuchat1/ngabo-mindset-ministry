import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteFinanceEntry,
  getFinanceLedger,
  saveFinanceEntry,
  saveSavingsGoal,
} from "@/lib/finance.functions";
import {
  categorySeries,
  formatEntryDate,
  formatUgx,
  inPeriod,
  monthlySeries,
  periodLabels,
  totals,
  type FinanceEntry,
  type FinanceEntryInput,
  type FinanceKind,
  type FinancePeriod,
  type SavingsGoalInput,
} from "@/lib/finance";
import { FinanceSummaryEmailPanel } from "./finance-summary-email";
import { FinanceActivity } from "./finance/finance-activity";
import { FinanceCategoryCards } from "./finance/finance-category-cards";
import { FinanceEntryForm } from "./finance/finance-entry-form";
import { FinanceFlowChart } from "./finance/finance-flow-chart";
import { FinanceSavingsGoal } from "./finance/finance-savings-goal";
import { FinanceWalletHero } from "./finance/finance-wallet-hero";
import "./finance/finance.css";

const ledgerKey = ["finance-ledger"] as const;

const periods = Object.keys(periodLabels) as FinancePeriod[];

export function AdminFinancePage() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ledgerKey,
    queryFn: () => getFinanceLedger(),
    refetchInterval: 30000,
  });

  const [period, setPeriod] = useState<FinancePeriod>("month");
  const [kindFilter, setKindFilter] = useState<"all" | FinanceKind>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<FinanceEntry | null>(null);
  const [deleting, setDeleting] = useState<FinanceEntry | null>(null);
  const [removing, setRemoving] = useState(false);

  const entries = useMemo(() => query.data?.entries ?? [], [query.data]);
  const viewerId = query.data?.viewerId ?? "";
  const isAdmin = query.data?.isAdmin ?? false;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return entries.filter(
      (entry) =>
        inPeriod(entry, period) &&
        (kindFilter === "all" || entry.kind === kindFilter) &&
        (!term ||
          `${entry.category} ${entry.source} ${entry.note} ${entry.created_by_name}`
            .toLowerCase()
            .includes(term)),
    );
  }, [entries, period, kindFilter, search]);

  const summary = useMemo(() => totals(filtered), [filtered]);
  const months = useMemo(() => monthlySeries(filtered), [filtered]);
  // Months the ledger has entries for, for the monthly summary email picker.
  const recordedMonths = useMemo(
    () => [...new Set(entries.map((entry) => entry.occurred_on.slice(0, 7)))],
    [entries],
  );
  const breakdownKind: FinanceKind = kindFilter === "income" ? "income" : "expense";
  const categories = useMemo(
    () => categorySeries(filtered, breakdownKind),
    [filtered, breakdownKind],
  );
  const largestExpense = useMemo(() => categorySeries(filtered, "expense")[0] ?? null, [filtered]);
  const categoryTotal = useMemo(
    () => categories.reduce((sum, item) => sum + item.amount, 0),
    [categories],
  );

  async function createEntry(values: FinanceEntryInput) {
    await saveFinanceEntry({ data: values });
    await client.invalidateQueries({ queryKey: ledgerKey });
    toast.success("Added to the ledger");
  }

  async function updateGoal(values: SavingsGoalInput) {
    await saveSavingsGoal({ data: values });
    await client.invalidateQueries({ queryKey: ledgerKey });
    toast.success("Savings goal updated");
  }

  async function updateEntry(values: FinanceEntryInput) {
    await saveFinanceEntry({ data: values });
    await client.invalidateQueries({ queryKey: ledgerKey });
    setEditing(null);
    toast.success("Entry updated");
  }

  async function confirmDelete() {
    if (!deleting) return;
    setRemoving(true);
    try {
      await deleteFinanceEntry({ data: { id: deleting.id } });
      await client.invalidateQueries({ queryKey: ledgerKey });
      setDeleting(null);
      toast.success("Entry removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove the entry.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section className="fin-wallet" aria-labelledby="finance-heading">
      <header className="fin-head">
        <div>
          <p className="fin-eyebrow">Shared ledger</p>
          <h2 id="finance-heading">Finance</h2>
          <p className="fin-sub">
            Record money that comes in and money that goes out, sorted into the category it belongs
            to. The whole team works from the same wallet.
          </p>
        </div>
        <div className="fin-period" role="group" aria-label="Period">
          {periods.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={period === key}
              onClick={() => setPeriod(key)}
            >
              {periodLabels[key]}
            </button>
          ))}
        </div>
      </header>

      {query.isPending ? (
        <p className="fin-empty">Loading the ledger…</p>
      ) : query.isError ? (
        <div role="alert" className="fin-empty">
          <p className="font-semibold text-foreground">The finance ledger could not be loaded.</p>
          <p className="mt-1">
            {query.error instanceof Error ? query.error.message : "Try again."}
          </p>
          <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <FinanceSavingsGoal goal={query.data?.goal ?? null} onSave={updateGoal} />

          <div className="fin-overview">
            <FinanceWalletHero
              balance={summary.balance}
              income={summary.income}
              expenses={summary.expenses}
              periodLabel={periodLabels[period]}
              entryCount={filtered.length}
              largestExpense={largestExpense}
            />
            <FinanceEntryForm onSubmit={createEntry} submitLabel="Add to ledger" />
            <FinanceFlowChart points={months} />
          </div>

          <section className="fin-block" aria-labelledby="fin-categories-heading">
            <div className="fin-block-head">
              <div>
                <h3 id="fin-categories-heading">
                  {breakdownKind === "income"
                    ? "Where the money came from"
                    : "Where the money went"}
                </h3>
                <p>
                  {breakdownKind === "income"
                    ? "Money in, grouped by category"
                    : "Money out, grouped by category"}
                </p>
              </div>
              <span className="fin-block-total">{formatUgx(categoryTotal)}</span>
            </div>
            <FinanceCategoryCards items={categories} kind={breakdownKind} total={categoryTotal} />
          </section>

          <FinanceActivity
            entries={filtered}
            hasLedger={entries.length > 0}
            viewerId={viewerId}
            isAdmin={isAdmin}
            search={search}
            onSearch={setSearch}
            kindFilter={kindFilter}
            onKindFilter={setKindFilter}
            onEdit={setEditing}
            onDelete={setDeleting}
          />

          {isAdmin && <FinanceSummaryEmailPanel months={recordedMonths} />}
        </>
      )}

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(value) => {
          if (!value) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit entry</DialogTitle>
            <DialogDescription>
              Change the amount, its category or where the money came from or went.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <FinanceEntryForm
              key={editing.id}
              entry={editing}
              variant="dialog"
              submitLabel="Save changes"
              onSubmit={updateEntry}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(value) => {
          if (!value && !removing) setDeleting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this entry?</DialogTitle>
            <DialogDescription>
              {deleting
                ? `${deleting.category} · ${formatUgx(Number(deleting.amount))} · ${formatEntryDate(deleting.occurred_on)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={removing} onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={removing} onClick={() => void confirmDelete()}>
              <Trash2 /> {removing ? "Removing…" : "Remove entry"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
