import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export type PickerMember = {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
};

function memberDisplayName(member: PickerMember) {
  return `${member.first_name} ${member.last_name}`.trim() || member.email;
}

type Props = {
  id: string;
  members: PickerMember[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
};

/** Searchable multi-select dropdown used to pick reminder recipients. */
export function ReminderMemberPicker({ id, members, selectedIds, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selected = useMemo(
    () =>
      selectedIds
        .map((memberId) => members.find((m) => m.user_id === memberId))
        .filter(Boolean) as PickerMember[],
    [members, selectedIds],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return members;
    return members.filter((member) =>
      `${member.first_name} ${member.last_name} ${member.email}`.toLowerCase().includes(needle),
    );
  }, [members, search]);

  function toggle(memberId: string) {
    onChange(
      selectedIds.includes(memberId)
        ? selectedIds.filter((value) => value !== memberId)
        : [...selectedIds, memberId],
    );
  }

  const summary =
    selectedIds.length === 0
      ? "Choose members…"
      : selectedIds.length === 1
        ? memberDisplayName(
            selected[0] ?? { user_id: "", first_name: "", last_name: "", email: "" },
          )
        : `${selectedIds.length} members selected`;

  return (
    <div className="rem-picker" ref={rootRef}>
      <button
        type="button"
        id={id}
        className="rem-picker-toggle"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={selectedIds.length ? "" : "rem-picker-placeholder"}>{summary}</span>
        <ChevronDown className={open ? "rem-picker-chevron is-open" : "rem-picker-chevron"} />
      </button>

      {selected.length > 0 && (
        <div className="rem-picker-chips">
          {selected.map((member) => (
            <span key={member.user_id} className="rem-chip">
              {memberDisplayName(member)}
              <button
                type="button"
                aria-label={`Remove ${memberDisplayName(member)}`}
                onClick={() => toggle(member.user_id)}
              >
                <X />
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="rem-picker-panel" id={`${id}-panel`}>
          <div className="rem-picker-search">
            <Search />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search members"
              aria-label="Search members"
              autoFocus
            />
          </div>
          <ul
            className="rem-picker-list"
            role="listbox"
            aria-multiselectable="true"
            aria-label="Members"
          >
            {filtered.length === 0 ? (
              <li className="rem-picker-empty">No members match your search.</li>
            ) : (
              filtered.map((member) => {
                const isSelected = selectedIds.includes(member.user_id);
                const name = memberDisplayName(member);
                return (
                  <li key={member.user_id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={isSelected ? "rem-picker-option is-selected" : "rem-picker-option"}
                      onClick={() => toggle(member.user_id)}
                    >
                      <span className="rem-picker-check">{isSelected && <Check />}</span>
                      <span className="rem-picker-option-text">
                        <strong>{name}</strong>
                        <small>{member.email}</small>
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          <div className="rem-picker-foot">
            <span>
              {selectedIds.length} {selectedIds.length === 1 ? "member" : "members"} selected
            </span>
            <button type="button" className="rem-picker-done" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
