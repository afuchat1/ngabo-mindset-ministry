// Browser read markers for member records (certificates and newsletters).
// A record counts as unread until the member opens it; opening it stores the
// marker here and clears the tab indicator.
export type RecordKind = "certificate" | "newsletter";
export type RecordReads = Record<string, string>;

const EVENT = "ngabo:record-reads";
const LIMIT = 500;

function storageKey(kind: RecordKind) {
  return `ngabo:record-reads:${kind}`;
}

export function loadRecordReads(kind: RecordKind): RecordReads {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey(kind)) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as RecordReads) : {};
  } catch {
    return {};
  }
}

export function markRecordRead(kind: RecordKind, id: string): RecordReads {
  const reads = loadRecordReads(kind);
  if (reads[id]) return reads;
  const next = Object.fromEntries(
    Object.entries({ ...reads, [id]: new Date().toISOString() }).slice(-LIMIT),
  );
  if (typeof window === "undefined") return next;
  try {
    window.localStorage.setItem(storageKey(kind), JSON.stringify(next));
  } catch {
    // Storage can be unavailable; the caller still keeps this read state for the visit.
  }
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function onRecordReadsChange(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function unreadRecords<T extends { id: string }>(items: T[], reads: RecordReads) {
  return items.filter((item) => !reads[item.id]).length;
}
