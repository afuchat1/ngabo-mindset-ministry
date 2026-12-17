// Team inbox reads live in the browser: a conversation leaves this administrator's
// inbox only after the team replies to it, not when it is opened. The member writing
// again (a new latest message id) brings it back.
export type AdminInboxReads = Record<string, string>;

const STORAGE_KEY = "ngabo:admin-inbox-reads";
const EVENT = "ngabo:admin-inbox-reads";
const LIMIT = 300;

export function loadAdminInboxReads(): AdminInboxReads {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as AdminInboxReads) : {};
  } catch {
    return {};
  }
}

export function markAdminInboxRead(ticketId: string, latestMessageId: string): AdminInboxReads {
  const reads = { ...loadAdminInboxReads(), [ticketId]: latestMessageId };
  const next = Object.fromEntries(Object.entries(reads).slice(-LIMIT));
  if (typeof window === "undefined") return next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable; the caller still keeps this read state for the visit.
  }
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function onAdminInboxReadsChange(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function latestMemberMessageId(messages: Array<{ id: string; sender_role: string }>) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message && message.sender_role === "member") return message.id;
  }
  return undefined;
}
