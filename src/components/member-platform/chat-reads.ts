// Unread tracking helpers for every member chat surface: community group chats,
// support tickets and report tickets. A conversation keeps counting messages
// from other people until you reply to it yourself — opening it is not enough.
// chat-reads.ts also keeps the browser read markers used by earlier surfaces.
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

// Reply-gated unread count: every message from someone else after your own
// latest message stays counted. Replying moves your latest message to now,
// which clears the count until a new message arrives from someone else.
export function unreadUntilReply<T extends { created_at: string }>(
  messages: T[],
  mine: (message: T) => boolean,
) {
  let floor = 0;
  for (const message of messages) {
    if (mine(message)) floor = Math.max(floor, Date.parse(message.created_at) || 0);
  }
  return messages.filter((message) => !mine(message) && (Date.parse(message.created_at) || 0) > floor).length;
}

const TEAM_ROLES = new Set(["admin", "staff", "support"]);

export function isTeamRole(role: string) {
  return TEAM_ROLES.has(role);
}

type SupportTicketLike = {
  status?: string | null;
  messages: Array<{ sender_role: string; created_at: string }>;
};

export function supportTicketReadKey(viewer: "member" | "staff", ticketId: string) {
  return `support-${viewer}-${ticketId}`;
}

// Support tickets: a closed (resolved) ticket never counts as unread — its row
// only shows the last message. An open ticket counts replies from the other
// side until the viewer answers or opens the conversation.
export function supportTicketUnread(
  ticket: SupportTicketLike,
  viewer: "member" | "staff",
  readAt?: string | undefined,
) {
  if (ticket.status === "resolved") return 0;
  const mine = viewer === "staff"
    ? (message: { sender_role: string }) => isTeamRole(message.sender_role)
    : (message: { sender_role: string }) => !isTeamRole(message.sender_role);
  let floor = readAt ? Date.parse(readAt) || 0 : 0;
  for (const message of ticket.messages) {
    if (mine(message)) floor = Math.max(floor, Date.parse(message.created_at) || 0);
  }
  return ticket.messages.filter(
    (message) => !mine(message) && (Date.parse(message.created_at) || 0) > floor,
  ).length;
}
