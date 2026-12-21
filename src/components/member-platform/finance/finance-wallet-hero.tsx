import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatAmount, formatUgx, type CategoryPoint } from "@/lib/finance";

type FinanceWalletHeroProps = {
  balance: number;
  income: number;
  expenses: number;
  periodLabel: string;
  entryCount: number;
  largestExpense: CategoryPoint | null;
};

/** The wallet itself: the balance that is left, and what moved to get there. */
export function FinanceWalletHero({
  balance,
  income,
  expenses,
  periodLabel,
  entryCount,
  largestExpense,
}: FinanceWalletHeroProps) {
  const spentShare = income > 0 ? Math.min(100, Math.round((expenses / income) * 100)) : null;

  return (
    <article className="fin-hero" aria-label={`Balance ${formatUgx(balance)}`}>
      <span className="fin-hero-glow" aria-hidden="true" />
      <div className="fin-hero-top">
        <span className="fin-hero-eyebrow">Balance left</span>
        <span className="fin-hero-period">{periodLabel}</span>
      </div>
      <p className="fin-hero-balance">
        <span>UGX</span>
        {formatAmount(balance)}
      </p>
      <div className="fin-hero-split">
        <div className="fin-hero-stat" data-kind="income">
          <span>
            <ArrowDownLeft size={14} aria-hidden="true" /> Money in
          </span>
          <strong>{formatUgx(income)}</strong>
        </div>
        <div className="fin-hero-stat" data-kind="expense">
          <span>
            <ArrowUpRight size={14} aria-hidden="true" /> Money out
          </span>
          <strong>{formatUgx(expenses)}</strong>
        </div>
      </div>
      {spentShare !== null && (
        <div className="fin-hero-meter">
          <div className="fin-hero-track" aria-hidden="true">
            <span style={{ width: `${Math.max(3, spentShare)}%` }} />
          </div>
          <p>{spentShare}% of the money in has been spent</p>
        </div>
      )}
      <p className="fin-hero-foot">
        {entryCount === 0
          ? "Nothing recorded yet in this period"
          : `${entryCount} ${entryCount === 1 ? "entry" : "entries"} in this period`}
        {largestExpense
          ? ` · Largest: ${largestExpense.category} (${formatUgx(largestExpense.amount)})`
          : ""}
      </p>
    </article>
  );
}
