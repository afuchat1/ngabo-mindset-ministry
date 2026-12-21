import { Pencil, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatEntryDate, formatUgx, type FinanceEntry, type FinanceKind } from "@/lib/finance";
import { categoryIcon } from "./finance-categories";

const kindFilters: Array<{ id: "all" | FinanceKind; label: string; name: string }> = [
  { id: "all", label: "All", name: "All transactions" },
  { id: "income", label: "In", name: "Money in only" },
  { id: "expense", label: "Out", name: "Money out only" },
];

type FinanceActivityProps = {
  entries: FinanceEntry[];
  hasLedger: boolean;
  viewerId: string;
  isAdmin: boolean;
  search: string;
  onSearch: (value: string) => void;
  kindFilter: "all" | FinanceKind;
  onKindFilter: (value: "all" | FinanceKind) => void;
  onEdit: (entry: FinanceEntry) => void;
  onDelete: (entry: FinanceEntry) => void;
};

/** Every transaction in the period, newest first, each one editable in place. */
export function FinanceActivity({
  entries,
  hasLedger,
  viewerId,
  isAdmin,
  search,
  onSearch,
  kindFilter,
  onKindFilter,
  onEdit,
  onDelete,
}: FinanceActivityProps) {
  return (
    <section className="fin-card" aria-labelledby="fin-activity-heading">
      <div className="fin-card-head">
        <h3 id="fin-activity-heading">Transactions</h3>
        <div className="fin-activity-tools">
          <div className="fin-seg" role="group" aria-label="Filter by type">
            {kindFilters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-label={filter.name}
                aria-pressed={kindFilter === filter.id}
                onClick={() => onKindFilter(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <div className="fin-search">
            <Search size={15} aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search transactions"
              placeholder="Search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
            />
          </div>
        </div>
      </div>

      {entries.length ? (
        <ul className="fin-rows">
          {entries.map((entry) => {
            const kind: FinanceKind = entry.kind === "income" ? "income" : "expense";
            const Icon = categoryIcon(entry.category, kind);
            const editable = isAdmin || entry.created_by === viewerId;
            const meta = [formatEntryDate(entry.occurred_on), entry.source]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={entry.id} className="fin-row">
                <span className="fin-row-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <div className="fin-row-body">
                  <p className="fin-row-title">{entry.category}</p>
                  <p className="fin-row-meta">{meta}</p>
                </div>
                <div className="fin-row-side">
                  <p className="fin-row-amount" data-kind={kind}>
                    {kind === "income" ? "+" : "−"} {formatUgx(Number(entry.amount))}
                  </p>
                  <div className="fin-row-actions">
                    {editable && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="fin-icon-button"
                        title={`Edit ${entry.category}`}
                        aria-label={`Edit ${entry.category} entry`}
                        onClick={() => onEdit(entry)}
                      >
                        <Pencil />
                      </Button>
                    )}
                    {isAdmin && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="fin-icon-button"
                        title={`Remove ${entry.category}`}
                        aria-label={`Remove ${entry.category} entry`}
                        onClick={() => onDelete(entry)}
                      >
                        <Trash2 className="text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="fin-empty">
          {hasLedger ? "No entries here." : "No transactions yet. Tap Add to record one."}
        </p>
      )}
    </section>
  );
}
