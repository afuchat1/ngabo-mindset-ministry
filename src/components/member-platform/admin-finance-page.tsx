import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteFinanceEntry, saveFinanceEntry, saveSavingsGoal } from "@/lib/finance.functions";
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
import { financeLedgerQuery } from "./dashboard-queries";
import { FinanceSummaryEmailPanel } from "./finance-summary-email";
import { FinanceActivity } from "./finance/finance-activity";
import { FinanceCategoryCards } from "./finance/finance-category-cards";
import { FinanceEntryForm } from "./finance/finance-entry-form";
import { FinanceFlowChart } from "./finance/finance-flow-chart";
import { FinanceSavingsGoal } from "./finance/finance-savings-goal";
import { FinanceWalletHero } from "./finance/finance-wallet-hero";
import "./finance/finance.css";

const ledgerKey = financeLedgerQuery.queryKey;

const periods = Object.keys(periodLabels) as FinancePeriod[];

// Short labels keep the period control on one line on a phone.
const shortPeriods: Record<FinancePeriod, string> = {
  month: "Month",
  quarter: "3 months",
  year: "Year",
  all: "All",
};

export function AdminFinancePage() {
  const client = useQueryClient();
  const query = useQuery(financeLedgerQuery);

  const [period, setPeriod] = useState<FinancePeriod>("month");
  const [kindFilter, setKindFilter] = useState<"all" | FinanceKind>("all");
  const [search, setSearch] = useState("");
  const [composing, setComposing] = useState(false);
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
          [
            entry.category,
            entry.source,
            entry.note,
            entry.created_by_name,
            entry.occurred_on,
            formatEntryDate(entry.occurred_on),
            formatUgx(Number(entry.amount)),
            String(Number(entry.amount)),
          ]
            .filter(Boolean)
            .join(" ")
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
  const categoryTotal = useMemo(
    () => categories.reduce((sum, item) => sum + item.amount, 0),
    [categories],
  );

  async function createEntry(values: FinanceEntryInput) {
    await saveFinanceEntry({ data: values });
    await client.invalidateQueries({ queryKey: ledgerKey });
    setComposing(false);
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
        <h2 id="finance-heading">Finance</h2>
        <div className="fin-period" role="group" aria-label="Period">
          {periods.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={period === key}
              aria-label={periodLabels[key]}
              onClick={() => setPeriod(key)}
            >
              {shortPeriods[key]}
            </button>
          ))}
        </div>
        <Button className="fin-add" onClick={() => setComposing(true)}>
          <Plus /> Add
        </Button>
      </header>

      {query.isPending ? (
        <p className="fin-empty">Loading…</p>
      ) : query.isError ? (
        <div role="alert" className="fin-empty">
          <p className="font-semibold text-foreground">The ledger could not be loaded.</p>
          <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="fin-grid">
            <FinanceWalletHero
              balance={summary.balance}
              income={summary.income}
              expenses={summary.expenses}
              periodLabel={periodLabels[period]}
            />
            <FinanceSavingsGoal goal={query.data?.goal ?? null} onSave={updateGoal} />
          </div>

          <section className="fin-card" aria-labelledby="fin-categories-heading">
            <div className="fin-card-head">
              <h3 id="fin-categories-heading">
                {breakdownKind === "income" ? "Money in" : "Money out"}
              </h3>
              <span className="fin-card-total">{formatUgx(categoryTotal)}</span>
            </div>
            <FinanceCategoryCards items={categories} kind={breakdownKind} total={categoryTotal} />
          </section>

          <FinanceFlowChart points={months} />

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
        open={composing}
        onOpenChange={(value) => {
          if (!value) setComposing(false);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add transaction</DialogTitle>
            <DialogDescription className="sr-only">
              Record money that came in or went out.
            </DialogDescription>
          </DialogHeader>
          <FinanceEntryForm
            key="new"
            submitLabel="Save"
            onSubmit={createEntry}
            onCancel={() => setComposing(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(value) => {
          if (!value) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit entry</DialogTitle>
            <DialogDescription className="sr-only">
              Change the amount, its category or its details.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <FinanceEntryForm
              key={editing.id}
              entry={editing}
              submitLabel="Save"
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
              <Trash2 /> {removing ? "Removing…" : "Remove"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
