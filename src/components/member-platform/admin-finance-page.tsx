import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { deleteFinanceEntry, getFinanceLedger, saveFinanceEntry } from "@/lib/finance.functions";
import { FinanceSummaryEmailPanel } from "./finance-summary-email";
import {
  categorySeries,
  categorySuggestions,
  compactAmount,
  financeEntrySchema,
  formatEntryDate,
  formatUgx,
  inPeriod,
  kampalaToday,
  monthlySeries,
  periodLabels,
  totals,
  type FinanceEntry,
  type FinanceKind,
  type FinancePeriod,
} from "@/lib/finance";

type Draft = {
  id?: string;
  kind: FinanceKind;
  amount: string;
  category: string;
  source: string;
  occurred_on: string;
  note: string;
};

function blankDraft(): Draft {
  return {
    kind: "expense",
    amount: "",
    category: "",
    source: "",
    occurred_on: kampalaToday(),
    note: "",
  };
}

const ledgerKey = ["finance-ledger"] as const;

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
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<FinanceEntry | null>(null);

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

  function show(entry: FinanceEntry | null) {
    setError("");
    setDraft(
      entry
        ? {
            id: entry.id,
            kind: entry.kind === "income" ? "income" : "expense",
            amount: String(entry.amount),
            category: entry.category,
            source: entry.source,
            occurred_on: entry.occurred_on,
            note: entry.note,
          }
        : blankDraft(),
    );
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const values = financeEntrySchema.parse({
        ...(draft.id ? { id: draft.id } : {}),
        kind: draft.kind,
        category: draft.category,
        source: draft.source,
        amount: draft.amount.trim() === "" ? Number.NaN : Number(draft.amount),
        occurred_on: draft.occurred_on,
        note: draft.note,
      });
      await saveFinanceEntry({ data: values });
      await client.invalidateQueries({ queryKey: ledgerKey });
      setOpen(false);
      toast.success(draft.id ? "Entry updated" : "Entry added to the ledger");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the entry.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteFinanceEntry({ data: { id: deleting.id } });
      await client.invalidateQueries({ queryKey: ledgerKey });
      setDeleting(null);
      toast.success("Entry removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove the entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-10" aria-labelledby="finance-heading">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="finance-heading" className="text-3xl font-extrabold">
            Finance tracker
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Record what came in and what went out, with its category and where it came from. The
            whole team sees the same ledger.
          </p>
        </div>
        <Button onClick={() => show(null)}>
          <Plus /> Add entry
        </Button>
      </div>

      {query.isPending ? (
        <p className="py-10 text-sm text-muted-foreground">Loading the ledger…</p>
      ) : query.isError ? (
        <div role="alert" className="py-10">
          <p className="font-semibold">The finance ledger could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {query.error instanceof Error ? query.error.message : "Try again."}
          </p>
          <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Income
              </p>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700">
                {formatUgx(summary.income)}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Expenses
              </p>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-orange-700">
                {formatUgx(summary.expenses)}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Balance
              </p>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">
                {formatUgx(summary.balance)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="finance-period">Period</Label>
              <select
                id="finance-period"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={period}
                onChange={(event) => setPeriod(event.target.value as FinancePeriod)}
              >
                {(Object.keys(periodLabels) as FinancePeriod[]).map((key) => (
                  <option key={key} value={key}>
                    {periodLabels[key]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="finance-kind">Type</Label>
              <select
                id="finance-kind"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={kindFilter}
                onChange={(event) => setKindFilter(event.target.value as "all" | FinanceKind)}
              >
                <option value="all">Income and expenses</option>
                <option value="income">Income only</option>
                <option value="expense">Expenses only</option>
              </select>
            </div>
            <div className="min-w-[180px] flex-1 space-y-1">
              <Label htmlFor="finance-search">Search</Label>
              <Input
                id="finance-search"
                type="search"
                placeholder="Category, place or person"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 rounded-lg border bg-card p-4">
              <h3 className="font-bold">Income and expenses by month</h3>
              <p className="mt-1 text-sm text-muted-foreground">{periodLabels[period]}</p>
              {months.length ? (
                <div className="mt-4 h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eceae6" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                      <YAxis
                        tickFormatter={(value: number) => compactAmount(value)}
                        tickLine={false}
                        axisLine={false}
                        fontSize={12}
                        width={48}
                      />
                      <Tooltip
                        formatter={(value: unknown) => formatUgx(Number(value))}
                        contentStyle={{ borderRadius: 8, fontSize: 13 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 13 }} />
                      <Bar dataKey="income" name="Income" fill="#1f7a4d" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="expenses"
                        name="Expenses"
                        fill="#c2410c"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Nothing recorded in this period yet.
                </p>
              )}
            </div>

            <div className="min-w-0 rounded-lg border bg-card p-4">
              <h3 className="font-bold">
                {breakdownKind === "income" ? "Income by category" : "Expenses by category"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {breakdownKind === "income" ? "Where the money came from" : "Where the money went"}
              </p>
              {categories.length ? (
                <ul className="mt-4 space-y-3">
                  {categories.map(({ category, amount }) => (
                    <li key={category}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-medium">{category}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {formatUgx(amount)}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full ${breakdownKind === "income" ? "bg-emerald-600" : "bg-orange-600"}`}
                          style={{
                            width: `${Math.max(4, (amount / categories[0]!.amount) * 100)}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No categories in this period yet.
                </p>
              )}
            </div>
          </div>

          {isAdmin && <FinanceSummaryEmailPanel months={recordedMonths} />}

          <div className="mt-6 overflow-hidden rounded-lg border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <caption className="sr-only">Recorded income and expenses</caption>
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Category
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Where it came from
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Recorded by
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length ? (
                    filtered.map((entry) => {
                      const editable = isAdmin || entry.created_by === viewerId;
                      return (
                        <tr key={entry.id} className="border-t align-top">
                          <td className="whitespace-nowrap px-4 py-3">
                            {formatEntryDate(entry.occurred_on)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                                entry.kind === "income"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-orange-50 text-orange-700"
                              }`}
                            >
                              {entry.kind === "income" ? (
                                <ArrowDownLeft size={12} />
                              ) : (
                                <ArrowUpRight size={12} />
                              )}
                              {entry.kind === "income" ? "Income" : "Expense"}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium">{entry.category}</td>
                          <td className="max-w-[260px] px-4 py-3 text-muted-foreground">
                            <span className="break-words">{entry.source || "—"}</span>
                            {entry.note && (
                              <span className="mt-1 block break-words text-xs">{entry.note}</span>
                            )}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums ${
                              entry.kind === "income" ? "text-emerald-700" : "text-orange-700"
                            }`}
                          >
                            {entry.kind === "income" ? "+" : "−"} {formatUgx(Number(entry.amount))}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                            {entry.created_by_name || "Team member"}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1">
                              {editable && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title={`Edit ${entry.category}`}
                                  aria-label={`Edit ${entry.category} entry`}
                                  onClick={() => show(entry)}
                                >
                                  <Pencil />
                                </Button>
                              )}
                              {isAdmin && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title={`Remove ${entry.category}`}
                                  aria-label={`Remove ${entry.category} entry`}
                                  onClick={() => setDeleting(entry)}
                                >
                                  <Trash2 className="text-destructive" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr className="border-t">
                      <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                        {entries.length
                          ? "No entries match these filters."
                          : "No finance entries yet. Add the first income or expense."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft.id ? "Edit entry" : "Add income or expense"}</DialogTitle>
            <DialogDescription>
              Record the amount, its category and where the money came from or went.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label>Type</Label>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Income or expense">
                {(["income", "expense"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={draft.kind === kind}
                    onClick={() => setDraft({ ...draft, kind })}
                    className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold ${
                      draft.kind === kind
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input bg-background text-muted-foreground"
                    }`}
                  >
                    {kind === "income" ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                    {kind === "income" ? "Income" : "Expense"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-amount">Amount (UGX)</Label>
              <Input
                id="finance-amount"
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
            <div className="space-y-2">
              <Label htmlFor="finance-category">Category</Label>
              <Input
                id="finance-category"
                list="finance-categories"
                required
                maxLength={80}
                placeholder={
                  draft.kind === "income" ? "e.g. Partnerships" : "e.g. Transport & travel"
                }
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
              />
              <datalist id="finance-categories">
                {categorySuggestions(draft.kind).map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-source">
                {draft.kind === "income" ? "Where it came from" : "What it paid for"}
              </Label>
              <Input
                id="finance-source"
                maxLength={160}
                placeholder={
                  draft.kind === "income"
                    ? "e.g. Sunday offering"
                    : "e.g. Transport to Gulu outreach"
                }
                value={draft.source}
                onChange={(event) => setDraft({ ...draft, source: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-date">Date</Label>
              <Input
                id="finance-date"
                type="date"
                required
                value={draft.occurred_on}
                onChange={(event) => setDraft({ ...draft, occurred_on: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-note">Notes (optional)</Label>
              <Textarea
                id="finance-note"
                maxLength={1000}
                rows={3}
                value={draft.note}
                onChange={(event) => setDraft({ ...draft, note: event.target.value })}
              />
            </div>
            {error && (
              <p role="alert" className="break-words text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button disabled={busy}>
                {busy ? "Saving…" : draft.id ? "Save changes" : "Add entry"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(value) => {
          if (!value && !busy) setDeleting(null);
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
            <Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void confirmDelete()}>
              <Trash2 /> {busy ? "Removing…" : "Remove entry"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
