import { z } from "zod";
import type { Tables } from "@/integrations/supabase/types";

// The finance tracker keeps one shared ledger for the ministry team:
// administrators, staff and support record income and expenses with a category
// and a note on where the money came from, and everyone reads the same list.

export type FinanceKind = "income" | "expense";

export type FinanceEntry = Tables<"finance_entries">;

export const incomeCategories = [
  "Offerings & tithes",
  "Donations",
  "Partnerships",
  "Course & training fees",
  "Product sales",
  "Grants",
  "Other income",
];

export const expenseCategories = [
  "Ministry & programmes",
  "Rent & utilities",
  "Transport & travel",
  "Salaries & honoraria",
  "Equipment & supplies",
  "Media & communication",
  "Events & conferences",
  "Missions & outreach",
  "Administration",
  "Other expenses",
];

export function categorySuggestions(kind: FinanceKind) {
  return kind === "income" ? incomeCategories : expenseCategories;
}

export const financeEntrySchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(["income", "expense"]),
  category: z.string().trim().min(1, "Add a category.").max(80),
  source: z.string().trim().max(160).default(""),
  amount: z
    .number({ invalid_type_error: "Enter an amount." })
    .positive("Enter an amount above zero.")
    .max(999_999_999_999, "That amount is too large."),
  occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date of the entry."),
  note: z.string().trim().max(1000).default(""),
});

export type FinanceEntryInput = z.infer<typeof financeEntrySchema>;

// One shared savings goal for the wallet: what the team is putting money aside for.
export type SavingsGoal = Tables<"finance_savings_goal">;

export const savingsGoalSchema = z.object({
  title: z.string().trim().min(1, "Name the goal.").max(120, "Keep the name under 120 characters."),
  target_amount: z
    .number({ invalid_type_error: "Enter the target amount." })
    .positive("The target must be above zero.")
    .max(999_999_999_999, "That amount is too large."),
  saved_amount: z
    .number({ invalid_type_error: "Enter what has been saved." })
    .min(0, "Saved money cannot be negative.")
    .max(999_999_999_999, "That amount is too large."),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
    .nullable(),
});

export type SavingsGoalInput = z.infer<typeof savingsGoalSchema>;

export function savingsProgress(goal: Pick<SavingsGoal, "target_amount" | "saved_amount"> | null) {
  const target = Number(goal?.target_amount ?? 0);
  const saved = Number(goal?.saved_amount ?? 0);
  const share = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
  return { target, saved, share, remaining: Math.max(0, target - saved) };
}

const moneyFormat = new Intl.NumberFormat("en-UG", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatAmount(amount: number) {
  return moneyFormat.format(amount);
}

export function formatUgx(amount: number) {
  return `UGX ${formatAmount(amount)}`;
}

export function compactAmount(amount: number) {
  const value = Math.abs(amount);
  if (value >= 1_000_000) return `${Number((value / 1_000_000).toFixed(1))}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(Math.round(value));
}

// Entries carry a Kampala calendar date, so "today" follows the ministry's
// timezone rather than the browser's.
export function kampalaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function formatEntryDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00Z`),
  );
}

export type FinancePeriod = "month" | "quarter" | "year" | "all";

export const periodLabels: Record<FinancePeriod, string> = {
  month: "This month",
  quarter: "Last 3 months",
  year: "This year",
  all: "All time",
};

export function periodStart(period: FinancePeriod, today = kampalaToday()) {
  if (period === "all") return null;
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (period === "month") return `${year}-${String(month).padStart(2, "0")}-01`;
  if (period === "year") return `${year}-01-01`;
  return new Date(Date.UTC(year, month - 3, 1)).toISOString().slice(0, 10);
}

export function inPeriod(
  entry: Pick<FinanceEntry, "occurred_on">,
  period: FinancePeriod,
  today = kampalaToday(),
) {
  const start = periodStart(period, today);
  return !start || entry.occurred_on >= start;
}

export function totals(entries: Array<Pick<FinanceEntry, "kind" | "amount">>) {
  const income = entries
    .filter((entry) => entry.kind === "income")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const expenses = entries
    .filter((entry) => entry.kind === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  return { income, expenses, balance: income - expenses };
}

export function monthLabel(key: string) {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7));
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export type MonthlyPoint = { key: string; label: string; income: number; expenses: number };

export function monthlySeries(
  entries: Array<Pick<FinanceEntry, "kind" | "amount" | "occurred_on">>,
): MonthlyPoint[] {
  const months = new Map<string, MonthlyPoint>();
  for (const entry of entries) {
    const key = entry.occurred_on.slice(0, 7);
    const point = months.get(key) ?? { key, label: monthLabel(key), income: 0, expenses: 0 };
    if (entry.kind === "income") point.income += Number(entry.amount);
    else point.expenses += Number(entry.amount);
    months.set(key, point);
  }
  return [...months.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-12);
}

export type CategoryPoint = { category: string; amount: number };

export function categorySeries(
  entries: Array<Pick<FinanceEntry, "kind" | "amount" | "category">>,
  kind: FinanceKind,
): CategoryPoint[] {
  const byCategory = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + Number(entry.amount));
  }
  return [...byCategory.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}
