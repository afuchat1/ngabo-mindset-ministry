import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MailCheck, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getFinanceMonthlySummary,
  sendDueFinanceMonthlySummary,
  sendFinanceMonthlySummary,
} from "@/lib/finance.functions";
import { formatUgx, formatEntryDate, kampalaToday } from "@/lib/finance";
import { monthTitle, previousMonthKey } from "@/lib/finance-summary";
import { SearchableSelect } from "@/components/searchable-select";

const summaryKey = (month: string) => ["finance-summary-email", month] as const;

/**
 * Sends the summary for the month that just ended, once, when an administrator
 * opens the administration workspace. The recorded send in the database is what
 * keeps it to one email per month, whatever device opens it.
 */
export function FinanceSummaryAutoSend() {
  const client = useQueryClient();
  const automatic = useQuery({
    queryKey: ["finance-summary-automatic"],
    queryFn: () => sendDueFinanceMonthlySummary(),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const announced = useRef(false);
  useEffect(() => {
    const result = automatic.data;
    if (announced.current || !result?.sent) return;
    announced.current = true;
    toast.success(
      `Monthly finance summary emailed to ${result.sent} ${result.sent === 1 ? "administrator" : "administrators"}`,
    );
    void client.invalidateQueries({ queryKey: ["finance-summary-email"] });
  }, [automatic.data, client]);
  return null;
}

function sentOn(value: string) {
  return formatEntryDate(value.slice(0, 10));
}

// The monthly digest of the shared ledger. It is emailed to every administrator at
// the start of the month (once, when the first administrator opens this workspace),
// and an administrator can send the month they are looking at by hand.
export function FinanceSummaryEmailPanel({ months }: { months: string[] }) {
  const client = useQueryClient();
  const currentMonth = kampalaToday().slice(0, 7);
  const options = useMemo(() => {
    const keys = new Set([...months, previousMonthKey(currentMonth)]);
    return [...keys].sort((left, right) => right.localeCompare(left));
  }, [months, currentMonth]);
  const [month, setMonth] = useState(() => previousMonthKey(currentMonth));
  const [confirmOpen, setConfirmOpen] = useState(false);

  const preview = useQuery({
    queryKey: summaryKey(month),
    queryFn: () => getFinanceMonthlySummary({ data: { month } }),
  });

  const send = useMutation({ mutationFn: () => sendFinanceMonthlySummary({ data: { month } }) });

  async function sendNow() {
    try {
      const result = await send.mutateAsync();
      if (result.skipped === "already_sent") {
        toast.info("This month's summary has already been emailed.");
      } else if (result.sent) {
        toast.success(
          `Summary emailed to ${result.sent} ${result.sent === 1 ? "administrator" : "administrators"}`,
        );
      } else {
        toast.error("The summary could not be emailed. Try again.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The summary could not be emailed.");
    } finally {
      setConfirmOpen(false);
      await client.invalidateQueries({ queryKey: summaryKey(month) });
    }
  }

  const data = preview.data;
  const summary = data?.summary;
  const alreadySent = data?.lastSend?.status === "sent" || data?.lastSend?.status === "sending";
  const empty = !summary || summary.entryCount === 0;

  return (
    <section
      className="overflow-hidden rounded-lg border bg-card"
      aria-labelledby="finance-summary-heading"
    >
      <FinanceSummaryAutoSend />
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0">
          <h3 id="finance-summary-heading" className="font-bold">
            Monthly summary email
          </h3>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            One month of income, expenses and categories, emailed to every administrator. It goes
            out at the start of each month and can be sent by hand from here.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="finance-summary-month" className="text-xs">
              Month
            </Label>
            <SearchableSelect
              id="finance-summary-month"
              ariaLabel="Month"
              placeholder="Choose a month"
              searchPlaceholder="Search months"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={month}
              onChange={setMonth}
              options={options.map((key) => ({ value: key, label: monthTitle(key), keywords: key }))}
            />
          </div>
          <Button
            type="button"
            disabled={preview.isPending || empty || alreadySent || send.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            <Send />{" "}
            {alreadySent ? "Already sent" : send.isPending ? "Sending…" : "Send to administrators"}
          </Button>
        </div>
      </div>

      {preview.isPending ? (
        <p className="p-4 text-sm text-muted-foreground">Preparing the summary…</p>
      ) : preview.isError ? (
        <div role="alert" className="p-4">
          <p className="font-semibold">The monthly summary could not be prepared.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {preview.error instanceof Error ? preview.error.message : "Try again."}
          </p>
          <Button variant="outline" className="mt-3" onClick={() => void preview.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 p-4 lg:grid-cols-2">
          <div className="min-w-0">
            <dl className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Income</dt>
                <dd className="font-semibold tabular-nums text-emerald-700">
                  {formatUgx(summary?.income ?? 0)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Expenses</dt>
                <dd className="font-semibold tabular-nums text-orange-700">
                  {formatUgx(summary?.expenses ?? 0)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-t pt-2">
                <dt className="font-medium">Balance</dt>
                <dd className="font-bold tabular-nums">{formatUgx(summary?.balance ?? 0)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">
              {empty
                ? `Nothing was recorded in ${monthTitle(month)}, so there is nothing to email.`
                : `${summary?.entryCount} ${summary?.entryCount === 1 ? "entry" : "entries"} · ${data?.recipientCount ?? 0} ${data?.recipientCount === 1 ? "administrator" : "administrators"} will receive it.`}
            </p>
            {data?.lastSend && (
              <p className="mt-2 flex items-start gap-2 text-sm">
                <MailCheck size={15} className="mt-0.5 flex-none text-primary" aria-hidden="true" />
                <span>
                  Sent {sentOn(data.lastSend.created_at)} to {data.lastSend.recipient_count}{" "}
                  {data.lastSend.recipient_count === 1 ? "administrator" : "administrators"}
                  {data.lastSend.trigger_source === "automatic" ? " (automatic)" : ""}
                  {data.lastSend.failed_count > 0 ? ` · ${data.lastSend.failed_count} failed` : ""}.
                </span>
              </p>
            )}
          </div>

          <details className="min-w-0 rounded-md border bg-background p-3">
            <summary className="cursor-pointer text-sm font-semibold">Preview the email</summary>
            <p className="mt-3 break-words text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {data?.email.subject}
            </p>
            <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
              {data?.email.message}
            </pre>
          </details>
        </div>
      )}

      <Dialog
        open={confirmOpen}
        onOpenChange={(value) => {
          if (!send.isPending) setConfirmOpen(value);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Email the {monthTitle(month)} summary?</DialogTitle>
            <DialogDescription>
              {data?.recipientCount ?? 0}{" "}
              {(data?.recipientCount ?? 0) === 1
                ? "administrator receives"
                : "administrators receive"}{" "}
              this summary. A month is only emailed once.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={send.isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={send.isPending} onClick={() => void sendNow()}>
              <Send /> {send.isPending ? "Sending…" : "Send summary"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
