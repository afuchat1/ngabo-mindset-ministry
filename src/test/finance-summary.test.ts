import { describe, expect, it } from "vitest";
import type { FinanceEntry } from "@/lib/finance";
import {
  dueSummaryMonth,
  financeSummaryEmail,
  monthStartDate,
  monthTitle,
  nextMonthKey,
  previousMonthKey,
  summarizeMonth,
  summaryMonthOptions,
} from "@/lib/finance-summary";

function entry(overrides: Partial<FinanceEntry> = {}): FinanceEntry {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    kind: "expense",
    category: "Transport & travel",
    source: "",
    amount: 1000,
    occurred_on: "2026-11-10",
    note: "",
    created_by: null,
    created_by_name: "Team member",
    created_at: "2026-11-10T00:00:00.000Z",
    updated_at: "2026-11-10T00:00:00.000Z",
    ...overrides,
  };
}

const ledger: FinanceEntry[] = [
  entry({
    kind: "income",
    category: "Offerings & tithes",
    amount: 2000000,
    occurred_on: "2026-11-02",
  }),
  entry({
    kind: "income",
    category: "Partnerships",
    amount: 1500000,
    occurred_on: "2026-11-15",
    source: "Partners' monthly support",
  }),
  entry({ kind: "income", category: "Partnerships", amount: 200000, occurred_on: "2026-11-20" }),
  entry({
    kind: "expense",
    category: "Rent & utilities",
    amount: 900000,
    occurred_on: "2026-11-01",
  }),
  entry({
    kind: "expense",
    category: "Transport & travel",
    amount: 180000,
    occurred_on: "2026-11-09",
  }),
  // The month before, for the comparison.
  entry({ kind: "income", category: "Donations", amount: 1000000, occurred_on: "2026-10-05" }),
  entry({
    kind: "expense",
    category: "Rent & utilities",
    amount: 1000000,
    occurred_on: "2026-10-01",
  }),
  // A month that is not part of the summary.
  entry({ kind: "income", category: "Grants", amount: 5000000, occurred_on: "2026-12-03" }),
];

describe("finance summary months", () => {
  it("moves between calendar months across a year boundary", () => {
    expect(previousMonthKey("2026-01")).toBe("2025-12");
    expect(previousMonthKey("2026-11")).toBe("2026-10");
    expect(nextMonthKey("2026-12")).toBe("2027-01");
    expect(monthStartDate("2026-11")).toBe("2026-11-01");
  });

  it("labels a month in full", () => {
    expect(monthTitle("2026-11")).toBe("November 2026");
  });

  it("offers recorded months plus the month that just ended, newest first", () => {
    expect(summaryMonthOptions(ledger, "2026-12-21")).toEqual(["2026-12", "2026-11", "2026-10"]);
  });

  it("treats last month as due only when something was recorded", () => {
    expect(dueSummaryMonth(ledger, "2026-12-01")).toBe("2026-11");
    expect(dueSummaryMonth(ledger, "2027-02-01")).toBeNull();
  });
});

describe("finance month summary", () => {
  const summary = summarizeMonth(ledger, "2026-11");

  it("totals the month's income and expenses without borrowing other months", () => {
    expect(summary.income).toBe(3700000);
    expect(summary.expenses).toBe(1080000);
    expect(summary.balance).toBe(2620000);
    expect(summary.entryCount).toBe(5);
  });

  it("breaks each side down by category, largest first", () => {
    expect(summary.incomeByCategory).toEqual([
      { category: "Offerings & tithes", amount: 2000000 },
      { category: "Partnerships", amount: 1700000 },
    ]);
    expect(summary.expensesByCategory).toEqual([
      { category: "Rent & utilities", amount: 900000 },
      { category: "Transport & travel", amount: 180000 },
    ]);
  });

  it("compares with the month before", () => {
    expect(summary.hasPrevious).toBe(true);
    expect(summary.incomeChange).toBe(270);
    expect(summary.expensesChange).toBe(8);
    expect(summary.topIncome).toMatchObject({ category: "Offerings & tithes", amount: 2000000 });
    expect(summary.topExpense).toMatchObject({ category: "Rent & utilities", amount: 900000 });
  });

  it("reports no comparison when the month before is empty", () => {
    const first = summarizeMonth(ledger, "2026-10");
    const isolated = summarizeMonth([entry({ occurred_on: "2026-05-04" })], "2026-05");
    expect(isolated.hasPrevious).toBe(false);
    expect(isolated.incomeChange).toBeNull();
    expect(isolated.expensesChange).toBeNull();
    expect(first.hasPrevious).toBe(false);
  });

  it("returns an empty summary for a month with no entries", () => {
    const empty = summarizeMonth(ledger, "2026-08");
    expect(empty.entryCount).toBe(0);
    expect(empty.income).toBe(0);
    expect(empty.incomeByCategory).toEqual([]);
  });
});

describe("finance summary email", () => {
  const summary = summarizeMonth(ledger, "2026-11");
  const { subject, message } = financeSummaryEmail(summary);

  it("names the month in the subject", () => {
    expect(subject).toBe("NGABO finance summary · November 2026");
  });

  it("states the totals, the categories and the comparison", () => {
    expect(message).toContain("Here is the NGABO finance summary for November 2026.");
    expect(message).toContain("Income       UGX 3,700,000");
    expect(message).toContain("Expenses     UGX 1,080,000");
    expect(message).toContain("Balance      UGX 2,620,000");
    expect(message).toContain("  · Partnerships — UGX 1,700,000");
    expect(message).toContain("  · Rent & utilities — UGX 900,000");
    expect(message).toContain("Largest income: Offerings & tithes — UGX 2,000,000");
    expect(message).toContain("Against October 2026: income up 270%, expenses up 8%.");
    expect(message).toContain("https://ngabomma.org/admin/finance");
  });

  it("sends an HTML version with the same numbers", () => {
    const { html } = financeSummaryEmail(summary);
    expect(html).toContain("Finance summary · November 2026");
    expect(html).toContain("UGX 3,700,000");
    expect(html).toContain("Partnerships");
    expect(html).toContain("https://ngabomma.org/admin/finance");
  });

  it("escapes category text so a note cannot break the email markup", () => {
    const { html } = financeSummaryEmail(
      summarizeMonth(
        [
          entry({
            kind: "income",
            category: "Grants <script>",
            amount: 5000,
            occurred_on: "2026-11-04",
          }),
        ],
        "2026-11",
      ),
    );
    expect(html).toContain("Grants &lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("keeps an empty month readable", () => {
    const empty = financeSummaryEmail(summarizeMonth([], "2026-08"));
    expect(empty.message).toContain("No income recorded.");
    expect(empty.message).toContain("No expenses recorded.");
    expect(empty.message).toContain("Based on 0 recorded entries.");
    expect(empty.message).not.toContain("Against");
  });
});
