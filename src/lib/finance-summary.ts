import type { FinanceEntry } from "./finance";
import { formatUgx, kampalaToday } from "./finance";

// The monthly finance summary is the administration's own digest of the shared
// ledger: one month of income and expenses, broken down by category, compared
// with the month before, and emailed to every administrator. Everything here is
// pure so the numbers and the email wording can be tested without a database.

export type FinanceSummaryCategory = { category: string; amount: number };

export type FinanceSummaryEntry = {
  category: string;
  source: string;
  amount: number;
  occurredOn: string;
};

export type FinanceMonthSummary = {
  /** Calendar month in the ministry's timezone, as `YYYY-MM`. */
  month: string;
  /** Human label, e.g. "November 2026". */
  label: string;
  previousLabel: string;
  income: number;
  expenses: number;
  balance: number;
  entryCount: number;
  incomeByCategory: FinanceSummaryCategory[];
  expensesByCategory: FinanceSummaryCategory[];
  topIncome: FinanceSummaryEntry | null;
  topExpense: FinanceSummaryEntry | null;
  previousIncome: number;
  previousExpenses: number;
  /** True when the month before has entries, so the comparison is meaningful. */
  hasPrevious: boolean;
  incomeChange: number | null;
  expensesChange: number | null;
};

export type FinanceSummaryEmail = { subject: string; message: string; html: string };

export function monthKey(date = new Date()) {
  return kampalaToday(date).slice(0, 7);
}

export function previousMonthKey(month: string) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const previous = new Date(Date.UTC(year, monthNumber - 2, 1));
  return `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function nextMonthKey(month: string) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const next = new Date(Date.UTC(year, monthNumber, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthTitle(month: string) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

export function monthStartDate(month: string) {
  return `${month}-01`;
}

/** Months the administration can summarise, newest first. */
export function summaryMonthOptions(
  entries: Array<Pick<FinanceEntry, "occurred_on">>,
  today = kampalaToday(),
) {
  const months = new Set(entries.map((entry) => entry.occurred_on.slice(0, 7)));
  months.add(previousMonthKey(today.slice(0, 7)));
  return [...months].sort((left, right) => right.localeCompare(left));
}

/** The month that is due for the automatic email: last month, when it has entries. */
export function dueSummaryMonth(
  entries: Array<Pick<FinanceEntry, "occurred_on">>,
  today = kampalaToday(),
) {
  const previous = previousMonthKey(today.slice(0, 7));
  return entries.some((entry) => entry.occurred_on.slice(0, 7) === previous) ? previous : null;
}

function changePercent(current: number, previous: number) {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function byCategory(entries: FinanceEntry[]): FinanceSummaryCategory[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    totals.set(entry.category, (totals.get(entry.category) ?? 0) + Number(entry.amount));
  }
  return [...totals.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort(
      (left, right) => right.amount - left.amount || left.category.localeCompare(right.category),
    );
}

function biggestEntry(entries: FinanceEntry[]): FinanceSummaryEntry | null {
  const top = entries.reduce<FinanceEntry | null>(
    (best, entry) => (!best || Number(entry.amount) > Number(best.amount) ? entry : best),
    null,
  );
  return top
    ? {
        category: top.category,
        source: top.source,
        amount: Number(top.amount),
        occurredOn: top.occurred_on,
      }
    : null;
}

export function summarizeMonth(entries: FinanceEntry[], month: string): FinanceMonthSummary {
  const previous = previousMonthKey(month);
  const inMonth = entries.filter((entry) => entry.occurred_on.slice(0, 7) === month);
  const previousMonth = entries.filter((entry) => entry.occurred_on.slice(0, 7) === previous);

  const incomeEntries = inMonth.filter((entry) => entry.kind === "income");
  const expenseEntries = inMonth.filter((entry) => entry.kind === "expense");
  const income = incomeEntries.reduce((sum, entry) => sum + Number(entry.amount), 0);
  const expenses = expenseEntries.reduce((sum, entry) => sum + Number(entry.amount), 0);
  const previousIncome = previousMonth
    .filter((entry) => entry.kind === "income")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const previousExpenses = previousMonth
    .filter((entry) => entry.kind === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  return {
    month,
    label: monthTitle(month),
    previousLabel: monthTitle(previous),
    income,
    expenses,
    balance: income - expenses,
    entryCount: inMonth.length,
    incomeByCategory: byCategory(incomeEntries),
    expensesByCategory: byCategory(expenseEntries),
    topIncome: biggestEntry(incomeEntries),
    topExpense: biggestEntry(expenseEntries),
    previousIncome,
    previousExpenses,
    hasPrevious: previousMonth.length > 0,
    incomeChange: changePercent(income, previousIncome),
    expensesChange: changePercent(expenses, previousExpenses),
  };
}

function changePhrase(label: string, change: number | null) {
  if (change === null) return null;
  if (Math.abs(change) < 0.05) return `${label} unchanged`;
  return `${label} ${change > 0 ? "up" : "down"} ${Math.abs(change)}%`;
}

function entryLine(label: string, entry: FinanceSummaryEntry | null) {
  if (!entry) return null;
  const source = entry.source.trim();
  return `${label}: ${entry.category} — ${formatUgx(entry.amount)}${source ? ` (${source})` : ""}`;
}

function categoryLines(title: string, categories: FinanceSummaryCategory[], empty: string) {
  const lines = [title];
  if (!categories.length) lines.push(`  ${empty}`);
  for (const category of categories) {
    lines.push(`  · ${category.category} — ${formatUgx(category.amount)}`);
  }
  return lines;
}

export function financeSummaryEmail(summary: FinanceMonthSummary): FinanceSummaryEmail {
  const subject = `NGABO finance summary · ${summary.label}`;
  const money = (label: string, amount: number) => `${label.padEnd(12)} ${formatUgx(amount)}`;
  const lines: string[] = [
    "Hello,",
    "",
    `Here is the NGABO finance summary for ${summary.label}.`,
    "",
    money("Income", summary.income),
    money("Expenses", summary.expenses),
    money("Balance", summary.balance),
    "",
    `Based on ${summary.entryCount} recorded ${summary.entryCount === 1 ? "entry" : "entries"}.`,
    "",
    ...categoryLines("Income by category", summary.incomeByCategory, "No income recorded."),
    "",
    ...categoryLines("Expenses by category", summary.expensesByCategory, "No expenses recorded."),
  ];

  const highlights = [
    entryLine("Largest income", summary.topIncome),
    entryLine("Largest expense", summary.topExpense),
  ].filter((line): line is string => Boolean(line));
  if (highlights.length) lines.push("", ...highlights);

  if (summary.hasPrevious) {
    const changes = [
      changePhrase("income", summary.incomeChange),
      changePhrase("expenses", summary.expensesChange),
    ].filter((line): line is string => Boolean(line));
    if (changes.length) lines.push("", `Against ${summary.previousLabel}: ${changes.join(", ")}.`);
  }

  lines.push(
    "",
    "Open the finance tracker: https://ngabomma.org/admin/finance",
    "",
    "This summary is emailed to every NGABO administrator at the start of each month.",
    "NGABO (MMA) Network & Ministries",
  );

  return { subject, message: lines.join("\n"), html: summaryHtml(summary) };
}

// ---------------------------------------------------------------------------
// The HTML version of the same summary, styled for an inbox
// ---------------------------------------------------------------------------

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entity: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entity[character] ?? character;
  });
}

function summaryRows(summary: FinanceMonthSummary) {
  const rows: Array<{ label: string; amount: number; tone: string; strong?: boolean }> = [
    { label: "Income", amount: summary.income, tone: "#1f7a4d" },
    { label: "Expenses", amount: summary.expenses, tone: "#c2410c" },
    { label: "Balance", amount: summary.balance, tone: "#242321", strong: true },
  ];
  return rows
    .map(
      (row) => `<tr>
        <td style="padding:9px 0;border-top:1px solid #eceae6;font-size:14px;color:#4b4a47;${
          row.strong ? "font-weight:700;color:#242321;" : ""
        }">${escapeHtml(row.label)}</td>
        <td align="right" style="padding:9px 0;border-top:1px solid #eceae6;font-size:14px;font-variant-numeric:tabular-nums;color:${row.tone};${
          row.strong ? "font-weight:700;" : "font-weight:600;"
        }">${escapeHtml(formatUgx(row.amount))}</td>
      </tr>`,
    )
    .join("");
}

function summaryList(title: string, categories: FinanceSummaryCategory[], empty: string) {
  const body = categories.length
    ? categories
        .map(
          (category) => `<tr>
            <td style="padding:6px 0;font-size:14px;color:#242321;">${escapeHtml(category.category)}</td>
            <td align="right" style="padding:6px 0;font-size:14px;font-variant-numeric:tabular-nums;color:#4b4a47;">${escapeHtml(formatUgx(category.amount))}</td>
          </tr>`,
        )
        .join("")
    : `<tr><td colspan="2" style="padding:6px 0;font-size:14px;color:#6b6a66;">${escapeHtml(empty)}</td></tr>`;
  return `<h2 style="margin:24px 0 6px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#6b6a66;">${escapeHtml(title)}</h2>
    <table role="presentation" width="100%" style="border-collapse:collapse;">${body}</table>`;
}

function summaryHtml(summary: FinanceMonthSummary) {
  const highlights = [
    entryLine("Largest income", summary.topIncome),
    entryLine("Largest expense", summary.topExpense),
  ].filter((line): line is string => Boolean(line));
  const changes = summary.hasPrevious
    ? [
        changePhrase("income", summary.incomeChange),
        changePhrase("expenses", summary.expensesChange),
      ].filter((line): line is string => Boolean(line))
    : [];

  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#f4f2ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#242321;">
  <table role="presentation" width="100%" style="border-collapse:collapse;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;border-collapse:collapse;background:#ffffff;border:1px solid #e6e2dc;border-radius:14px;">
        <tr><td style="padding:26px 26px 8px;">
          <p style="margin:0;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b6a66;">NGABO (MMA) Network &amp; Ministries</p>
          <h1 style="margin:8px 0 4px;font-size:21px;line-height:1.3;">Finance summary · ${escapeHtml(summary.label)}</h1>
          <p style="margin:0;font-size:14px;color:#4b4a47;">Here is the finance summary for ${escapeHtml(summary.label)}.</p>
        </td></tr>
        <tr><td style="padding:8px 26px 0;">
          <table role="presentation" width="100%" style="border-collapse:collapse;">${summaryRows(summary)}</table>
          <p style="margin:10px 0 0;font-size:13px;color:#6b6a66;">Based on ${summary.entryCount} recorded ${summary.entryCount === 1 ? "entry" : "entries"}.</p>
          ${summaryList("Income by category", summary.incomeByCategory, "No income recorded.")}
          ${summaryList("Expenses by category", summary.expensesByCategory, "No expenses recorded.")}
          ${
            highlights.length
              ? `<div style="margin:22px 0 0;padding:12px 14px;border-radius:10px;background:#f7f6f4;">
                  ${highlights
                    .map(
                      (line) =>
                        `<p style="margin:0 0 6px;font-size:13px;color:#242321;">${escapeHtml(line)}</p>`,
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${
            changes.length
              ? `<p style="margin:16px 0 0;font-size:13px;color:#4b4a47;">Against ${escapeHtml(summary.previousLabel)}: ${escapeHtml(changes.join(", "))}.</p>`
              : ""
          }
        </td></tr>
        <tr><td style="padding:22px 26px 26px;">
          <a href="https://ngabomma.org/admin/finance" style="display:inline-block;border-radius:999px;background:#242321;padding:11px 20px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Open the finance tracker</a>
          <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#6b6a66;">This summary is emailed to every NGABO administrator at the start of each month.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
