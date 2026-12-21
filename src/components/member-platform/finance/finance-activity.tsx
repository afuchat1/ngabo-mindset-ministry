import { Pencil, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatEntryDate, formatUgx, type FinanceEntry, type FinanceKind } from "@/lib/finance";
import { categoryIcon, categoryTone } from "./finance-categories";

const kindFilters: Array<{ id: "all" | FinanceKind; label: string }> = [
  { id: "all", label: "All" },
  { id: "income", label: "Money in" },
  { id: "expense", label: "Money out" },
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
        <div>
          <h3 id="fin-activity-heading">Transactions</h3>
          <p>
            {entries.length} {entries.length === 1 ? "record" : "records"} shown
          </p>
        </div>
        <div className="fin-activity-tools">
          <div className="fin-seg" role="group" aria-label="Filter by type">
            {kindFilters.map((filter) => (
              <button
                key={filter.id}
                type="button"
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
              placeholder="Search transactions"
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
            const tone = categoryTone(entry.category);
            const editable = isAdmin || entry.created_by === viewerId;
            const meta = [entry.source, entry.note].filter(Boolean).join(" · ");
            return (
              <li key={entry.id} className="fin-row">
                <span
                  className="fin-row-icon"
                  style={{ background: tone.background, color: tone.color }}
                  aria-hidden="true"
                >
                  <Icon size={17} />
                </span>
                <div className="fin-row-body">
                  <p className="fin-row-title">{entry.category}</p>
                  <p className="fin-row-meta">
                    <span className="fin-row-date">{formatEntryDate(entry.occurred_on)}</span>
                    {meta ? ` · ${meta}` : ""}
                    {` · ${entry.created_by_name || "Team member"}`}
                  </p>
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
          {hasLedger
            ? "No entries match this period or search."
            : "The ledger is empty. Record the first transaction above."}
        </p>
      )}
    </section>
  );
}
