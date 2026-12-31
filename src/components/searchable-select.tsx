import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type SearchableSelectOption = {
  value: string;
  label: string;
  /** Extra words a search should match, such as an email or a code. */
  keywords?: string;
};

type SearchableSelectProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  ariaLabel?: string;
  className?: string;
  wrapperClassName?: string;
  panelClassName?: string;
  disabled?: boolean;
};

/**
 * A selection list that always carries its own search box, so a long list of
 * members, courses or tickets can be narrowed down before anything is picked.
 */
export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Choose an option",
  searchPlaceholder = "Search…",
  emptyText = "No matches found",
  ariaLabel,
  className,
  wrapperClassName,
  panelClassName,
  disabled = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const wrapper = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const query = term.trim().toLowerCase();
    if (!query) return options;
    return options.filter((option) =>
      `${option.label} ${option.keywords ?? ""}`.toLowerCase().includes(query),
    );
  }, [options, term]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function choose(next: string) {
    onChange(next);
    setOpen(false);
    setTerm("");
  }

  return (
    <div className={cn("relative", wrapperClassName)} ref={wrapper}>
      <button
        type="button"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel ?? placeholder}
        disabled={disabled}
        className={cn(
          "flex w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden="true" />
      </button>
      {open && (
        <div
          className={cn(
            "absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md",
            panelClassName,
          )}
        >
          <div className="flex items-center gap-2 border-b px-2.5 py-2">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              autoFocus
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
          <ul id={listId} role="listbox" className="max-h-60 overflow-y-auto p-1">
            {filtered.length ? (
              filtered.map((option) => (
                <li key={option.value || "__empty"}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={option.value === value}
                    className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent focus:bg-accent focus:outline-none"
                    onClick={() => choose(option.value)}
                  >
                    <span className="truncate">{option.label}</span>
                    {option.value === value && (
                      <Check className="size-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))
            ) : (
              <li className="px-2 py-2 text-sm text-muted-foreground">{emptyText}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
