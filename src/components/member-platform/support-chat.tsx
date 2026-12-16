import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, Headphones, LifeBuoy, Plus, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getMemberInbox } from "@/lib/member-platform.functions";
import {
  useCreateMemberSupportTicket,
  useMarkMemberInboxTicketRead,
  useMemberSupportTickets,
  useReplyToMemberSupportTicket,
} from "./use-platform";
import { EmptyState, ErrorState, LoadingState, MemberWorkspace, StatusPill } from "./shared";
import { ChatAvatar, ChatDay, ChatRoomMenu, ChatRoomShell, MessageBubble, chatDate, chatTime } from "./chat-kit";
import "./workspace.css";

export type SupportChatMessage = { id: string; sender_role: string; body: string; created_at: string };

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

type ReplyInput = { ticket_id: string; message: string; resolve?: boolean };

function ticketReference(ticket: SupportChatTicket) {
  return `#${String(ticket.ticket_number).padStart(6, "0")}`;
}

function memberName(ticket: SupportChatTicket) {
  return [ticket.member?.first_name, ticket.member?.last_name].filter(Boolean).join(" ") || ticket.member?.email || "Member";
}

function isTeamMessage(role: string) {
  return role === "admin" || role === "staff" || role === "support";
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
  onOpenTicket?: ((ticketId: string) => void) | undefined;
  onNewRequest?: (() => void) | undefined;
  newRequestLabel?: string | undefined;
}) {
  const staff = viewer === "staff";
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");
  const [search, setSearch] = useState("");
  const [closeOpen, setCloseOpen] = useState(false);
  const [closingMessage, setClosingMessage] = useState("This conversation is closed. If you still need help, open a new request and our team will pick it up.");
  const endRef = useRef<HTMLDivElement>(null);

  const active = tickets.find(ticket => ticket.id === activeId) ?? null;
  const openCount = tickets.filter(ticket => ticket.status !== "resolved").length;

  const filtered = useMemo(() => tickets.filter(ticket => {
    const matchesFilter = filter === "all" || (filter === "open" ? ticket.status !== "resolved" : ticket.status === "resolved");
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${ticket.subject} ${memberName(ticket)} ${ticket.messages.at(-1)?.body ?? ""}`.toLowerCase().includes(term);
    return matchesFilter && matchesSearch;
  }), [tickets, filter, search]);

  useLayoutEffect(() => {
    if (active) endRef.current?.scrollIntoView({ block: "end" });
  }, [active?.id, active?.messages.length, active?.status]);

  function openTicket(ticket: SupportChatTicket) {
    setActiveId(ticket.id);
    setDraft("");
    setError("");
    onOpenTicket?.(ticket.id);
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!active || !draft.trim()) return;
    setError("");
    try {
      await onSend({ ticket_id: active.id, message: draft.trim() });
      setDraft("");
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close this ticket.");
    }
  }

  function copyReference(ticket: SupportChatTicket) {
    void navigator.clipboard?.writeText(ticketReference(ticket)).catch(() => undefined);
  }

  return (
    <>
      <section>
        <div className="chat-list-head">
          <div>
            <h2>{staff ? "Support conversations" : "Your conversations"}</h2>
            <p>{tickets.length} {tickets.length === 1 ? "conversation" : "conversations"} · {openCount} open</p>
          </div>
          {onNewRequest && <Button size="sm" className="mp-btn-primary mp-btn-small" onClick={onNewRequest}><Plus size={14} /> {newRequestLabel}</Button>}
        </div>

        {isPending ? <LoadingState label="Loading support conversations" />
          : errorMessage ? <ErrorState message={errorMessage} onRetry={onRetry ?? (() => undefined)} />
          : !tickets.length ? (
            <div className="mp-panel">
              <EmptyState
                icon={Headphones}
                title="No conversations yet"
                detail={staff ? "Member requests will appear here as soon as they start one." : "If you need guidance, start a conversation. We will be glad to help."}
                action={onNewRequest ? <Button className="mp-btn-primary" onClick={onNewRequest}>{newRequestLabel}</Button> : undefined}
              />
            </div>
          ) : (
            <>
              <div className="mp-filter-row">
                <div className="mp-tabs" role="tablist" aria-label="Filter conversations">
                  {([["all", "All"], ["open", "Open"], ["closed", "Closed"]] as const).map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={filter === key} className="mp-tab" onClick={() => setFilter(key)}>{label}</button>
                  ))}
                </div>
                <label className="mp-search">
                  <Search size={15} />
                  <input aria-label="Search conversations" placeholder={staff ? "Search members or requests" : "Search your requests"} value={search} onChange={event => setSearch(event.target.value)} />
                </label>
              </div>

              {!filtered.length ? (
                <p className="py-10 text-center text-sm text-muted-foreground">No conversations match this view.</p>
              ) : (
                <ul className="chat-list">
                  {filtered.map(ticket => {
                    const last = ticket.messages.at(-1);
                    const unread = unreadIds.includes(ticket.id);
                    return (
                      <li key={ticket.id}>
                        <button type="button" className={`chat-row w-full text-left ${unread ? "is-unread" : ""}`} onClick={() => openTicket(ticket)}>
                          <ChatAvatar label={staff ? memberName(ticket) : ticket.subject} icon={staff ? LifeBuoy : Headphones} />
                          <span className="chat-row-main">
                            <span className="chat-row-top">
                              <strong>{ticket.subject}</strong>
                              <time>{chatTime(ticket.updated_at)}</time>
                            </span>
                            <span className="chat-row-preview">{last ? `${isTeamMessage(last.sender_role) ? "NGABO team: " : ""}${last.body}` : "No messages yet"}</span>
                            <span className="chat-row-foot">
                              <span className="chat-row-ref">{ticketReference(ticket)}</span>
                              {staff && <span className="text-[13px] text-muted-foreground">· {memberName(ticket)}</span>}
                              <StatusPill status={ticket.status} />
                              {unread && <span className="chat-unread-dot" aria-label="Unread messages" />}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
      </section>

      {active && (
        <ChatRoomShell
          onBack={() => { setActiveId(null); setDraft(""); setError(""); }}
          title={active.subject}
          subtitle={<>
            {ticketReference(active)}
            <span className="chat-status-inline"> · {active.status.replaceAll("_", " ")}</span>
            {staff
              ? ` · ${memberName(active)}${active.member?.email ? ` · ${active.member.email}` : ""}`
              : ` · Opened ${chatDate(active.created_at)}`}
          </>}
          avatar={<ChatAvatar label={staff ? memberName(active) : active.subject} icon={staff ? LifeBuoy : Headphones} />}
          meta={<StatusPill status={active.status} />}
          actions={staff && active.status !== "resolved"
            ? <button type="button" className="chat-close-button" onClick={() => setCloseOpen(true)}><CheckCircle2 size={15} /><span>Close ticket</span></button>
            : undefined}
          menu={<ChatRoomMenu actions={[
            ...(staff && active.status !== "resolved" ? [{ label: "Close ticket", icon: CheckCircle2, onSelect: () => setCloseOpen(true), danger: true }] : []),
            { label: "Copy reference", icon: Copy, onSelect: () => copyReference(active) },
            ...(onNewRequest ? [{ label: newRequestLabel, icon: Plus, onSelect: onNewRequest }] : []),
          ]} />}
          banner={active.status === "resolved"
            ? <div className="chat-banner"><CheckCircle2 size={15} /> This conversation is closed. Open a new request if you need more help.</div>
            : undefined}
          composer={active.status === "resolved"
            ? <div className="chat-closed"><CheckCircle2 size={16} /> This conversation is closed and cannot receive new messages.</div>
            : (
              <form className="chat-composer" onSubmit={sendReply}>
                <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={1} maxLength={5000} placeholder="Message" aria-label={staff ? "Reply to the member" : "Reply to the NGABO team"} />
                <button type="submit" disabled={sending || !draft.trim()} aria-label="Send message"><Send size={18} /></button>
              </form>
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
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Close this ticket</DialogTitle>
              <DialogDescription>The member is emailed this closing message and cannot reply to this ticket afterwards.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="mp-field"><Label htmlFor="close-ticket-message">Closing message</Label><Textarea id="close-ticket-message" rows={4} maxLength={5000} value={closingMessage} onChange={event => setClosingMessage(event.target.value)} /></div>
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

export function MemberSupportChat({ pendingAccess = false }: { pendingAccess?: boolean } = {}) {
  const query = useMemberSupportTickets();
  const create = useCreateMemberSupportTicket();
  const reply = useReplyToMemberSupportTicket();
  const markInboxTicketRead = useMarkMemberInboxTicketRead();
  const inbox = useQuery({ queryKey: ["member-inbox"], queryFn: () => getMemberInbox(), refetchInterval: 30_000 });
  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const tickets = (query.data ?? []) as SupportChatTicket[];

  async function createTicket(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await create.mutateAsync({ subject, message });
      setSubject("");
      setMessage("");
      setCreateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your support request.");
    }
  }

  return (
    <MemberWorkspace
      pendingAccess={pendingAccess}
      active="/dashboard/support"
      title="Member support"
      description="Contact the NGABO team and follow your requests."
    >
      <SupportChatWorkspace
        viewer="member"
        tickets={tickets}
        isPending={query.isPending}
        errorMessage={query.isError ? (query.error instanceof Error ? query.error.message : "Your conversations could not be loaded.") : undefined}
        onRetry={() => void query.refetch()}
        sending={reply.isPending}
        unreadIds={inbox.data?.unread_ticket_ids ?? []}
        onOpenTicket={ticketId => { void markInboxTicketRead.mutateAsync(ticketId).catch(() => undefined); }}
        onNewRequest={() => { setError(""); setCreateOpen(true); }}
        newRequestLabel="New request"
        onSend={async input => { await reply.mutateAsync({ ticket_id: input.ticket_id, message: input.message }); }}
      />
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="mp-modal-content sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">Start a conversation</DialogTitle>
            <DialogDescription>Share a little context so our team can support you well.</DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={createTicket}>
            <div className="mp-field"><Label htmlFor="support-subject">Subject</Label><Input id="support-subject" required minLength={1} maxLength={160} value={subject} onChange={event => setSubject(event.target.value)} placeholder="What can we help with?" /></div>
            <div className="mp-field"><Label htmlFor="support-message">Message</Label><Textarea id="support-message" required maxLength={5000} value={message} onChange={event => setMessage(event.target.value)} placeholder="Add the details our team should know…" /></div>
            {error && <p className="mp-form-error" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button className="mp-btn-primary" disabled={create.isPending}>{create.isPending ? "Sending…" : "Send request"} <Send size={14} /></Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </MemberWorkspace>
  );
}
