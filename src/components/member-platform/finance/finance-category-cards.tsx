import { formatUgx, type CategoryPoint, type FinanceKind } from "@/lib/finance";
import { categoryIcon } from "./finance-categories";

type FinanceCategoryCardsProps = {
  items: CategoryPoint[];
  kind: FinanceKind;
  total: number;
};

/** One clean row per category, so the team sees where the money is going. */
export function FinanceCategoryCards({ items, kind, total }: FinanceCategoryCardsProps) {
  if (!items.length) {
    return <p className="fin-empty">Nothing recorded here yet.</p>;
  }

  const largest = items[0]!.amount;

  return (
    <ul className="fin-cats">
      {items.map(({ category, amount }) => {
        const Icon = categoryIcon(category, kind);
        const share = total > 0 ? Math.round((amount / total) * 100) : 0;
        return (
          <li key={category} className="fin-cat">
            <span className="fin-cat-icon" aria-hidden="true">
              <Icon size={17} />
            </span>
            <div className="fin-cat-body">
              <p className="fin-cat-name">{category}</p>
              <div className="fin-cat-track" aria-hidden="true">
                <span style={{ width: `${Math.max(4, Math.round((amount / largest) * 100))}%` }} />
              </div>
            </div>
            <p className="fin-cat-amount">
              {formatUgx(amount)}
              <span>{share}%</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
