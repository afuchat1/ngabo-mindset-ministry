import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Headphones, LifeBuoy, Plus, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getMemberInbox } from "@/lib/member-platform.functions";
import {
  useCreateMemberSupportTicket,
  useMarkMemberInboxTicketRead,
  useMemberSupportTickets,
  useReplyToMemberSupportTicket,
} from "./use-platform";
import { ErrorState, LoadingState, MemberWorkspace, StatusPill } from "./shared";
import { ChatAvatar, ChatDay, ChatRoomShell, MessageBubble, ReplyBar, chatTime, type ChatReply } from "./chat-kit";
import { AttachmentPicker } from "./chat-attachment";
import { chatPreviewText, type ChatAttachment, type ChatAttachmentMeta } from "./chat-attachments";
import { latestMemberMessageId, markAdminInboxRead } from "./inbox-reads";
import { supabase } from "@/integrations/supabase/client";
import "./workspace.css";

export type SupportChatMessage = {
  id: string;
  sender_role: string;
  body: string;
  created_at: string;
  reply_to_id?: string | null;
} & ChatAttachmentMeta;

export type SupportChatTicket = {
  id: string;
  ticket_number: number;
  subject: string;
  status: string;
  created_at: string;
  updated_at: string;
  member?: { first_name?: string | null; last_name?: string | null; email?: string | null } | null;
  messages: SupportChatMessage[];
};

type ReplyInput = {
  ticket_id: string;
  message: string;
  resolve?: boolean;
  attachment?: ChatAttachment | null;
  /** The message this reply answers, chosen by swiping it. */
  reply_to?: string | null;
};

function ticketReference(ticket: SupportChatTicket) {
  return `#${String(ticket.ticket_number).padStart(6, "0")}`;
}

function memberName(ticket: SupportChatTicket) {
  return [ticket.member?.first_name, ticket.member?.last_name].filter(Boolean).join(" ") || ticket.member?.email || "Member";
}

function isTeamMessage(role: string) {
  return role === "admin" || role === "staff" || role === "support";
}

function latestTime(messages: SupportChatMessage[], predicate: (message: SupportChatMessage) => boolean) {
  return messages.reduce((latest, message) => (predicate(message) ? Math.max(latest, Date.parse(message.created_at)) : latest), 0);
}

// The team has unread messages when the member wrote after the team's last reply.
// Opening a conversation does not clear them; only replying does.
function teamUnreadCount(ticket: SupportChatTicket) {
  const floor = latestTime(ticket.messages, message => isTeamMessage(message.sender_role));
  return ticket.messages.filter(message => !isTeamMessage(message.sender_role) && Date.parse(message.created_at) > floor).length;
}

// A member has unread messages when the team replied after the member's own last message.
function memberUnreadCount(ticket: SupportChatTicket) {
  const floor = latestTime(ticket.messages, message => !isTeamMessage(message.sender_role));
  return ticket.messages.filter(message => isTeamMessage(message.sender_role) && Date.parse(message.created_at) > floor).length;
}

// The quoted message is attributed the same way its own bubble is.
function supportReplyAuthor(message: SupportChatMessage, ticket: SupportChatTicket, staff: boolean) {
  if (isTeamMessage(message.sender_role)) return "NGABO team";
  return staff ? memberName(ticket) : "You";
}

function supportQuote(
  message: SupportChatMessage,
  ticket: SupportChatTicket,
  staff: boolean,
): ChatReply {
  return {
    id: message.id,
    author: supportReplyAuthor(message, ticket, staff),
    body: message.body,
    attachmentName: message.attachment_name,
  };
}

/** The quote shown on a message that answers another one. */
function supportReply(
  message: SupportChatMessage,
  ticket: SupportChatTicket,
  staff: boolean,
): ChatReply {
  const original = ticket.messages.find(item => item.id === message.reply_to_id);
  if (!original) return { id: message.reply_to_id ?? "", author: "Message", body: "", missing: true };
  return supportQuote(original, ticket, staff);
}

export function SupportChatWorkspace({
  tickets,
  viewer,
  isPending = false,
  errorMessage,
  onRetry,
  onSend,
  sending = false,
  unreadIds = [],
  initialTicketId,
  onOpenTicket,
  onNewRequest,
  newRequestLabel = "New request",
}: {
  tickets: SupportChatTicket[];
  viewer: "member" | "staff";
  isPending?: boolean | undefined;
  errorMessage?: string | undefined;
  onRetry?: (() => void) | undefined;
  onSend: (input: ReplyInput) => Promise<unknown>;
  sending?: boolean | undefined;
  unreadIds?: string[] | undefined;
  initialTicketId?: string | undefined;
  onOpenTicket?: ((ticket: SupportChatTicket) => void) | undefined;
  onNewRequest?: (() => void) | undefined;
  newRequestLabel?: string | undefined;
}) {
  const staff = viewer === "staff";
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [replyTo, setReplyTo] = useState<SupportChatMessage | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [closeOpen, setCloseOpen] = useState(false);
  const [closingMessage, setClosingMessage] = useState("This conversation is closed. If you still need help, open a new request and our team will pick it up.");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const active = tickets.find(ticket => ticket.id === activeId) ?? null;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term
      ? tickets.filter(ticket => `${ticket.subject} ${memberName(ticket)} ${ticket.messages.at(-1)?.body ?? ""}`.toLowerCase().includes(term))
      : tickets;
  }, [tickets, search]);

  useLayoutEffect(() => {
    if (active) endRef.current?.scrollIntoView({ block: "end" });
  }, [active?.id, active?.messages.length, active?.status]);

  function openTicket(ticket: SupportChatTicket) {
    setActiveId(ticket.id);
    setDraft("");
    setAttachment(null);
    setReplyTo(null);
    setError("");
    onOpenTicket?.(ticket);
  }

  function startReply(message: SupportChatMessage) {
    setReplyTo(message);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  // Opening a conversation from the inbox opens that room directly.
  const openedInitialTicket = useRef<string | null>(null);
  useEffect(() => {
    if (!initialTicketId || openedInitialTicket.current === initialTicketId) return;
    const ticket = tickets.find(entry => entry.id === initialTicketId);
    if (!ticket) return;
    openedInitialTicket.current = initialTicketId;
    openTicket(ticket);
  }, [initialTicketId, tickets, onOpenTicket]);

  // Replying is what clears a conversation from the team inbox, never opening it.
  function markReplied(ticket: SupportChatTicket) {
    if (!staff) return;
    const latestMemberMessage = latestMemberMessageId(ticket.messages);
    if (latestMemberMessage) markAdminInboxRead(ticket.id, latestMemberMessage);
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!active || (!draft.trim() && !attachment)) return;
    setError("");
    const answered = replyTo;
    try {
      await onSend({ ticket_id: active.id, message: draft.trim(), attachment, reply_to: answered?.id ?? null });
      markReplied(active);
      setDraft("");
      setAttachment(null);
      setReplyTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this reply.");
    }
  }

  async function closeTicket() {
    if (!active) return;
    setError("");
    setCloseOpen(false);
    try {
      await onSend({ ticket_id: active.id, message: closingMessage.trim() || "This conversation is closed.", resolve: true });
      markReplied(active);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close this ticket.");
    }
  }

  return (
    <>
      <section className="chat-inbox">
        <div className="chat-toolbar">
          <label className="chat-search">
            <Search size={16} />
            <input aria-label="Search conversations" placeholder="Search" value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          {onNewRequest && <button type="button" className="chat-new" onClick={onNewRequest}><Plus size={17} aria-hidden="true" /><span>{newRequestLabel}</span></button>}
        </div>

        {isPending ? <LoadingState label="Loading conversations" />
          : errorMessage ? <ErrorState message={errorMessage} onRetry={onRetry ?? (() => undefined)} />
          : !filtered.length ? (
            <div className="chat-empty">
              <p>{tickets.length ? "No conversations match your search." : "No requests yet."}</p>
              {!tickets.length && onNewRequest && <button type="button" className="chat-new" onClick={onNewRequest}><Plus size={17} aria-hidden="true" /><span>Create a request</span></button>}
            </div>
          )
          : (
            <ul className="chat-list">
              {filtered.map(ticket => {
                const last = ticket.messages.at(-1);
                const unread = staff
                  ? teamUnreadCount(ticket)
                  : unreadIds.includes(ticket.id) ? memberUnreadCount(ticket) : 0;
                return (
                  <li key={ticket.id}>
                    <button type="button" className={`chat-row w-full text-left ${unread ? "is-unread" : ""}`} onClick={() => openTicket(ticket)}>
                      <ChatAvatar label={staff ? memberName(ticket) : ticket.subject} icon={staff ? LifeBuoy : Headphones} />
                      <span className="chat-row-main">
                        <span className="chat-row-top">
                          <strong>{staff ? memberName(ticket) : ticket.subject}</strong>
                          <span className="chat-row-side">
                            <time>{chatTime(ticket.updated_at)}</time>
                            {ticket.status === "resolved" && <span className="chat-row-tag">Closed</span>}
                          </span>
                        </span>
                        <span className="chat-row-preview">{last ? `${isTeamMessage(last.sender_role) ? "NGABO team: " : ""}${chatPreviewText(last.body, last.attachment_name)}` : ticket.subject}</span>
                      </span>
                      {unread > 0 && <span className="chat-unread-count" aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`}>{unread > 99 ? "99+" : unread}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
      </section>

      {active && (
        <ChatRoomShell
          onBack={() => { setActiveId(null); setDraft(""); setReplyTo(null); setError(""); }}
          title={staff ? memberName(active) : active.subject}
          subtitle={<>
            {staff ? active.subject : ticketReference(active)}
            <span className="chat-status-inline"> · {active.status.replaceAll("_", " ")}</span>
          </>}
          avatar={<ChatAvatar label={staff ? memberName(active) : active.subject} icon={staff ? LifeBuoy : Headphones} />}
          meta={<StatusPill status={active.status} />}
          actions={staff && active.status !== "resolved"
            ? <button type="button" className="chat-close-button" aria-label="Close this ticket" onClick={() => setCloseOpen(true)}><CheckCircle2 size={15} /><span>Close ticket</span></button>
            : undefined}
          banner={active.status === "resolved"
            ? <div className="chat-banner"><CheckCircle2 size={15} /> Closed. Open a new request if you need more help.</div>
            : undefined}
          composer={active.status === "resolved"
            ? <div className="chat-closed"><CheckCircle2 size={16} /> Conversation closed</div>
            : (
              <div className="chat-composer-stack">
                {replyTo && (
                  <ReplyBar reply={supportQuote(replyTo, active, staff)} onCancel={() => setReplyTo(null)} />
                )}
                <form className="chat-composer" onSubmit={sendReply}>
                  <AttachmentPicker
                    scope={{ kind: "ticket", id: active.id }}
                    value={attachment}
                    onChange={setAttachment}
                    disabled={sending}
                    allowVideo={staff}
                  />
                  <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} rows={1} maxLength={5000} placeholder={replyTo ? "Reply to this message" : "Message"} aria-label={staff ? "Reply to the member" : "Reply to the NGABO team"} />
                  <button type="submit" disabled={sending || (!draft.trim() && !attachment)} aria-label="Send message"><Send size={18} /></button>
                </form>
              </div>
            )}
        >
          {!active.messages.length ? <p className="m-auto text-sm text-muted-foreground">This conversation has no messages yet.</p>
            : active.messages.map((message, index) => {
              const teamMessage = isTeamMessage(message.sender_role);
              const mine = staff ? teamMessage : !teamMessage;
              const previous = active.messages[index - 1];
              const newDay = !previous || new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString();
              return (
                <div key={message.id} className="contents">
                  {newDay && <ChatDay value={message.created_at} />}
                  <MessageBubble
                    mine={mine}
                    sender={teamMessage ? "NGABO team" : staff ? memberName(active) : undefined}
                    body={message.body}
                    createdAt={message.created_at}
                    attachment={message}
                    messageId={message.id}
                    replyTo={message.reply_to_id ? supportReply(message, active, staff) : null}
                    onReply={active.status === "resolved" ? undefined : () => startReply(message)}
                  />
                </div>
              );
            })}
          <div ref={endRef} />
          {error && <p role="alert" className="chat-banner">{error}</p>}
        </ChatRoomShell>
      )}

      {staff && (
        <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Close this ticket</DialogTitle>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="mp-field"><Label htmlFor="close-ticket-message">Message to the member</Label><Textarea id="close-ticket-message" rows={3} maxLength={5000} value={closingMessage} onChange={event => setClosingMessage(event.target.value)} /></div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCloseOpen(false)}>Cancel</Button>
                <Button type="button" disabled={sending || !closingMessage.trim()} onClick={() => void closeTicket()}>{sending ? "Closing…" : "Close ticket"}</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export function MemberSupportChat({ pendingAccess = false, ticketId }: { pendingAccess?: boolean; ticketId?: string | undefined } = {}) {
  const query = useMemberSupportTickets();
  const create = useCreateMemberSupportTicket();
  const reply = useReplyToMemberSupportTicket();
  const markInboxTicketRead = useMarkMemberInboxTicketRead();
  const inbox = useQuery({ queryKey: ["member-inbox"], queryFn: () => getMemberInbox(), refetchInterval: 30_000 });
  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const tickets = (query.data ?? []) as SupportChatTicket[];

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)); }, []);

  async function createTicket(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await create.mutateAsync({ subject, message, attachment });
      setSubject("");
      setMessage("");
      setAttachment(null);
      setCreateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your support request.");
    }
  }

  return (
    <MemberWorkspace
      pendingAccess={pendingAccess}
      active="/dashboard/support"
      title="Support"
    >
      <SupportChatWorkspace
        viewer="member"
        tickets={tickets}
        isPending={query.isPending}
        errorMessage={query.isError ? (query.error instanceof Error ? query.error.message : "Your conversations could not be loaded.") : undefined}
        onRetry={() => void query.refetch()}
        sending={reply.isPending}
        unreadIds={inbox.data?.unread_ticket_ids ?? []}
        initialTicketId={ticketId}
        onOpenTicket={ticket => { void markInboxTicketRead.mutateAsync(ticket.id).catch(() => undefined); }}
        onNewRequest={() => { setError(""); setCreateOpen(true); }}
        newRequestLabel="New request"
        onSend={async input => { await reply.mutateAsync({ ticket_id: input.ticket_id, message: input.message, attachment: input.attachment ?? null, reply_to: input.reply_to ?? null }); }}
      />
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="mp-modal-content sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">New request</DialogTitle>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={createTicket}>
            <div className="mp-field"><Label htmlFor="support-subject">Subject</Label><Input id="support-subject" required minLength={1} maxLength={160} value={subject} onChange={event => setSubject(event.target.value)} placeholder="What can we help with?" /></div>
            <div className="mp-field"><Label htmlFor="support-message">Message</Label><Textarea id="support-message" maxLength={5000} value={message} onChange={event => setMessage(event.target.value)} placeholder="Add the details our team should know…" /></div>
            {userId && (
              <div className="chat-attach-row">
                <AttachmentPicker scope={{ kind: "draft", id: userId }} value={attachment} onChange={setAttachment} disabled={create.isPending} />
                <span className="chat-attach-hint">Add a screenshot or a file (up to 10 MB)</span>
              </div>
            )}
            {error && <p className="mp-form-error" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button className="mp-btn-primary" disabled={create.isPending || (!message.trim() && !attachment)}>{create.isPending ? "Sending…" : "Send request"} <Send size={14} /></Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </MemberWorkspace>
  );
}
