import { formatAmount, formatUgx } from "@/lib/finance";

type FinanceWalletHeroProps = {
  balance: number;
  income: number;
  expenses: number;
  periodLabel: string;
};

/** The wallet itself: what is left, and what moved to get there. */
export function FinanceWalletHero({
  balance,
  income,
  expenses,
  periodLabel,
}: FinanceWalletHeroProps) {
  return (
    <article className="fin-hero" aria-label={`Balance ${formatUgx(balance)}`}>
      <div className="fin-hero-top">
        <span>Balance</span>
        <span>{periodLabel}</span>
      </div>
      <p className="fin-hero-balance">
        <span>UGX</span>
        {formatAmount(balance)}
      </p>
      <dl className="fin-hero-stats">
        <div>
          <dt>Money in</dt>
          <dd>{formatUgx(income)}</dd>
        </div>
        <div>
          <dt>Money out</dt>
          <dd>{formatUgx(expenses)}</dd>
        </div>
      </dl>
    </article>
  );
}
