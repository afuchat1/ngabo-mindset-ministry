// Unread tracking for community group chats. Team support reads live in
// inbox-reads.ts; this store covers the chat surfaces that have no server-side
// read marker, so unread counts work without a schema change.
export type ChatReads = Record<string, string>;

const STORAGE_KEY = "ngabo:chat-reads";
const EVENT = "ngabo:chat-reads";
const LIMIT = 400;

export function loadChatReads(): ChatReads {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as ChatReads) : {};
  } catch {
    return {};
  }
}

export function markChatRead(key: string, at: string): ChatReads {
  const reads = loadChatReads();
  if (reads[key] && Date.parse(reads[key]) >= Date.parse(at)) return reads;
  const next = Object.fromEntries(Object.entries({ ...reads, [key]: at }).slice(-LIMIT));
  if (typeof window === "undefined") return next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable; the caller still keeps this read state for the visit.
  }
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function onChatReadsChange(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

// Messages written by other people after the last read marker.
export function unreadCount(
  messages: Array<{ created_at: string; user_id?: string }>,
  readAt: string | undefined,
  meId?: string | null,
) {
  const floor = readAt ? Date.parse(readAt) : 0;
  return messages.filter(
    (message) => (meId ? message.user_id !== meId : true) && Date.parse(message.created_at) > floor,
  ).length;
}
