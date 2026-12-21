import { formatUgx, type CategoryPoint, type FinanceKind } from "@/lib/finance";
import { categoryIcon, categoryTone } from "./finance-categories";

type FinanceCategoryCardsProps = {
  items: CategoryPoint[];
  kind: FinanceKind;
  total: number;
};

/** One card per category, so a team can see where the money is going. */
export function FinanceCategoryCards({ items, kind, total }: FinanceCategoryCardsProps) {
  if (!items.length) {
    return (
      <p className="fin-empty">
        {kind === "income"
          ? "No money in has been recorded for this period yet."
          : "No money out has been recorded for this period yet."}
      </p>
    );
  }

  const largest = items[0]!.amount;

  return (
    <ul className="fin-cats">
      {items.map(({ category, amount }) => {
        const Icon = categoryIcon(category, kind);
        const tone = categoryTone(category);
        const share = total > 0 ? Math.round((amount / total) * 100) : 0;
        return (
          <li key={category} className="fin-cat">
            <div className="fin-cat-top">
              <span
                className="fin-cat-icon"
                style={{ background: tone.background, color: tone.color }}
              >
                <Icon size={17} aria-hidden="true" />
              </span>
              <span className="fin-cat-share">{share}%</span>
            </div>
            <p className="fin-cat-name">{category}</p>
            <p className="fin-cat-amount">{formatUgx(amount)}</p>
            <div className="fin-cat-track" aria-hidden="true">
              <span
                style={{
                  width: `${Math.max(4, Math.round((amount / largest) * 100))}%`,
                  background: tone.color,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
