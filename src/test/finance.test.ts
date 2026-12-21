import { describe, expect, it } from "vitest";
import {
  categorySeries,
  financeEntrySchema,
  formatUgx,
  inPeriod,
  monthlySeries,
  periodStart,
  totals,
  type FinanceEntry,
} from "@/lib/finance";

function entry(overrides: Partial<FinanceEntry> = {}): FinanceEntry {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    kind: "expense",
    category: "Transport & travel",
    source: "",
    amount: 1000,
    occurred_on: "2026-12-10",
    note: "",
    created_by: null,
    created_by_name: "Team member",
    created_at: "2026-12-10T00:00:00.000Z",
    updated_at: "2026-12-10T00:00:00.000Z",
    ...overrides,
  };
}

describe("finance totals", () => {
  it("adds income and expenses separately and reports the balance", () => {
    const result = totals([
      entry({ kind: "income", amount: 500000 }),
      entry({ kind: "income", amount: 250000 }),
      entry({ kind: "expense", amount: 120000 }),
    ]);
    expect(result.income).toBe(750000);
    expect(result.expenses).toBe(120000);
    expect(result.balance).toBe(630000);
  });
});

describe("finance periods", () => {
  it("starts each period on the ministry's calendar", () => {
    expect(periodStart("month", "2026-12-21")).toBe("2026-12-01");
    expect(periodStart("quarter", "2026-12-21")).toBe("2026-10-01");
    expect(periodStart("year", "2026-12-21")).toBe("2026-01-01");
    expect(periodStart("all", "2026-12-21")).toBeNull();
  });

  it("keeps entries inside the chosen period", () => {
    expect(inPeriod(entry({ occurred_on: "2026-12-02" }), "month", "2026-12-21")).toBe(true);
    expect(inPeriod(entry({ occurred_on: "2026-11-30" }), "month", "2026-12-21")).toBe(false);
    expect(inPeriod(entry({ occurred_on: "2026-10-01" }), "quarter", "2026-12-21")).toBe(true);
    expect(inPeriod(entry({ occurred_on: "2026-09-30" }), "quarter", "2026-12-21")).toBe(false);
    expect(inPeriod(entry({ occurred_on: "2024-01-01" }), "all", "2026-12-21")).toBe(true);
  });
});

describe("finance chart data", () => {
  it("groups income and expenses by month in date order", () => {
    const points = monthlySeries([
      entry({ occurred_on: "2026-11-04", kind: "income", amount: 200000 }),
      entry({ occurred_on: "2026-12-02", kind: "expense", amount: 50000 }),
      entry({ occurred_on: "2026-11-20", kind: "expense", amount: 25000 }),
    ]);
    expect(points.map((point) => point.key)).toEqual(["2026-11", "2026-12"]);
    expect(points[0]).toMatchObject({ income: 200000, expenses: 25000 });
    expect(points[1]).toMatchObject({ income: 0, expenses: 50000 });
  });

  it("breaks one kind down by category, largest first", () => {
    const points = categorySeries(
      [
        entry({ category: "Transport & travel", amount: 40000 }),
        entry({ category: "Rent & utilities", amount: 300000 }),
        entry({ category: "Transport & travel", amount: 10000 }),
        entry({ category: "Partnerships", kind: "income", amount: 900000 }),
      ],
      "expense",
    );
    expect(points).toEqual([
      { category: "Rent & utilities", amount: 300000 },
      { category: "Transport & travel", amount: 50000 },
    ]);
  });
});

describe("finance entry validation", () => {
  it("accepts a complete entry", () => {
    const parsed = financeEntrySchema.parse({
      kind: "expense",
      category: " Transport & travel ",
      source: "Trip to Gulu",
      amount: 75000,
      occurred_on: "2026-12-21",
    });
    expect(parsed.category).toBe("Transport & travel");
    expect(parsed.note).toBe("");
  });

  it("rejects an amount of zero or a missing category", () => {
    expect(() =>
      financeEntrySchema.parse({
        kind: "income",
        category: "Donations",
        amount: 0,
        occurred_on: "2026-12-21",
      }),
    ).toThrow();
    expect(() =>
      financeEntrySchema.parse({
        kind: "income",
        category: "   ",
        amount: 5000,
        occurred_on: "2026-12-21",
      }),
    ).toThrow();
  });
});

describe("finance money formatting", () => {
  it("prints amounts in Ugandan shillings", () => {
    expect(formatUgx(1250000)).toBe("UGX 1,250,000");
  });
});
