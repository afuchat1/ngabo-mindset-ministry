import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Pencil, Plus, Search, Send, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  ChatAvatar,
  ChatDay,
  ChatRoomShell,
  MessageBubble,
  ReplyBar,
  chatTime,
  type ChatReply,
} from "./chat-kit";
import { unreadUntilReply } from "./chat-reads";
import { AttachmentPicker } from "./chat-attachment";
import {
  chatPreviewText,
  releasePendingAttachment,
  uploadChatAttachment,
  type ChatAttachment,
  type ChatAttachmentMeta,
  type PendingChatAttachment,
} from "./chat-attachments";
import {
  formatRecordDate,
  memberDisplayName,
  type CourseReport,
  type MemberOption,
} from "@/lib/credentials";
import "./chat-app.css";

const db = supabase as any;

export type ReportTicket = CourseReport & {
  course_title?: string | null;
  member?: MemberOption | null;
};

export type ReportTicketMessage = {
  id: string;
  report_id: string;
  author_id: string | null;
  author_role: "admin" | "member";
  body: string;
  created_at: string;
  reply_to_id?: string | null;
  pending?: boolean;
} & ChatAttachmentMeta;

type PreviewRow = Pick<
  ReportTicketMessage,
  "report_id" | "author_id" | "author_role" | "body" | "created_at" | "attachment_name"
>;

const messageColumns =
  "id,report_id,author_id,author_role,body,created_at,reply_to_id,attachment_path,attachment_name,attachment_mime,attachment_size";

// Performance is the first thing an administrator scans for, so the badge is
// tinted the same way as the member-side record cards.
const performanceTone: Record<string, string> = {
  Excellent: "ok",
  "Very good": "ok",
  Good: "accent",
  Satisfactory: "accent",
  "Needs improvement": "wait",
};

function performanceTagClass(performance: string) {
  const tone = performanceTone[performance];
  return tone ? `ng-cred-tag ${tone}` : "ng-cred-tag";
}

function plainText(html?: string | null) {
  return (html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The message a reply answers, attributed the way the bubbles are. */
function ticketQuote(
  message: ReportTicketMessage,
  conversation: ReportTicketMessage[],
  ticket: ReportTicket,
  staff: boolean,
): ChatReply {
  const name = (role: "admin" | "member") =>
    role === "admin" ? "NGABO team" : staff ? memberDisplayName(ticket.member) : "You";
  const original = conversation.find((item) => item.id === message.reply_to_id);
  if (!original) {
    return { id: message.reply_to_id ?? "", author: name("member"), body: "", missing: true };
  }
  return {
    id: original.id,
    author: name(original.author_role),
    body: original.body,
    attachmentName: original.attachment_name,
  };
}

/** The replies on one ticket, refreshed while the thread is open. */
function useReportMessages(ticketId: string | null) {
  const key = useMemo(() => ["report-ticket-messages", ticketId ?? ""], [ticketId]);
  return useQuery({
    queryKey: key,
    enabled: Boolean(ticketId),
    staleTime: 5_000,
    refetchInterval: 8_000,
    queryFn: async (): Promise<ReportTicketMessage[]> => {
      const { data, error } = await db
        .from("course_report_messages")
        .select(messageColumns)
        .eq("report_id", ticketId)
        .order("created_at", { ascending: true })
        .limit(300);
      // Until the newest database migration is applied the thread has no replies.
      if (error) {
        if (/course_report_messages|schema cache|does not exist/i.test(error.message)) return [];
        throw error;
      }
      return (data ?? []) as ReportTicketMessage[];
    },
  });
}

/** The latest reply of every visible ticket, so the list can preview and count them. */
function useTicketPreviews(idsKey: string) {
  return useQuery({
    queryKey: ["report-ticket-previews", idsKey],
    enabled: Boolean(idsKey),
    refetchInterval: 20_000,
    queryFn: async () => {
      const last: Record<string, PreviewRow> = {};
      const all: Record<string, PreviewRow[]> = {};
      const ids = idsKey.split(",").filter(Boolean);
      if (!ids.length) return { last, all };
      const { data, error } = await db
        .from("course_report_messages")
        .select("report_id,author_id,author_role,body,created_at,attachment_name")
        .in("report_id", ids)
        .order("created_at", { ascending: false })
        .limit(500);
      // A ticket without the newest database migration simply has no replies yet.
      if (error) return { last, all };
      for (const row of (data ?? []) as PreviewRow[]) {
        if (!last[row.report_id]) last[row.report_id] = row;
        (all[row.report_id] ??= []).push(row);
      }
      return { last, all };
    },
  });
}

export type ReportTicketUnreadItem = {
  ticketId: string;
  title: string;
  unread: number;
  body: string;
  created_at: string;
};

/** Unread replies on each report ticket, counted until the viewer replies. */
export function useReportTicketUnreadItems(
  tickets: Array<{ id: string; title?: string | null; created_at?: string | null }>,
) {
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    try {
      const getUser = (supabase as any)?.auth?.getUser;
      if (typeof getUser !== "function") return;
      void Promise.resolve(getUser())
        .then((result: any) => {
          if (alive) setMe(result?.data?.user?.id ?? null);
        })
        .catch(() => undefined);
    } catch {
      // Auth can be unavailable in a test or signed-out render.
    }
    return () => {
      alive = false;
    };
  }, []);
  const idsKey = useMemo(
    () =>
      tickets
        .map((ticket) => ticket.id)
        .sort()
        .join(","),
    [tickets],
  );
  const previews = useTicketPreviews(idsKey);
  if (!me) return [] as ReportTicketUnreadItem[];
  return tickets.flatMap((ticket) => {
    const rows = previews.data?.all[ticket.id] ?? [];
    const unread = unreadUntilReply(rows, (reply) => reply.author_id === me);
    if (!unread) return [];
    const latest = rows[0];
    return [
      {
        ticketId: ticket.id,
        title: ticket.title ?? "Report ticket",
        unread,
        body:
          latest?.body?.trim() ||
          (latest?.attachment_name ? `Shared a file: ${latest.attachment_name}` : ""),
        created_at: latest?.created_at ?? ticket.created_at ?? "",
      },
    ];
  });
}

/** Unread replies across a member's report tickets, shown on the records tab. */
export function useReportTicketUnreadCount(tickets: Array<{ id: string }>) {
  return useReportTicketUnreadItems(tickets).reduce((total, item) => total + item.unread, 0);
}

export function ReportTicketWorkspace({
  viewer,
  tickets,
  isPending = false,
  errorMessage,
  onRetry,
  onCompose,
  composeLabel = "Write a report",
  onEdit,
  onDelete,
}: {
  viewer: "member" | "admin";
  tickets: ReportTicket[];
  isPending?: boolean | undefined;
  errorMessage?: string | undefined;
  onRetry?: (() => void) | undefined;
  onCompose?: (() => void) | undefined;
  composeLabel?: string | undefined;
  onEdit?: ((ticket: ReportTicket) => void) | undefined;
  onDelete?: ((ticket: ReportTicket) => void) | undefined;
}) {
  const staff = viewer === "admin";
  const client = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<PendingChatAttachment | null>(null);
  const [replyTo, setReplyTo] = useState<ReportTicketMessage | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, []);

  const idsKey = useMemo(
    () =>
      tickets
        .map((ticket) => ticket.id)
        .sort()
        .join(","),
    [tickets],
  );
  const previews = useTicketPreviews(idsKey);
  const active = tickets.find((ticket) => ticket.id === activeId) ?? null;
  const messages = useReportMessages(active?.id ?? null);
  const messagesKey = ["report-ticket-messages", active?.id ?? ""];

  const lastReplyAt = (ticket: ReportTicket) =>
    previews.data?.last[ticket.id]?.created_at ?? ticket.updated_at;

  const openTicketId = active?.id ?? null;

  useEffect(() => {
    if (openTicketId) endRef.current?.scrollIntoView({ block: "end" });
  }, [openTicketId, messages.data?.length]);

  function open(ticket: ReportTicket) {
    setActiveId(ticket.id);
    setDraft("");
    setAttachment(null);
    setReplyTo(null);
    setError("");
  }

  function startReply(message: ReportTicketMessage) {
    setReplyTo(message);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!active || !me || sending || (!body && !attachment)) return;
    const role = staff ? "admin" : "member";
    const pending = attachment;
    const answered = replyTo;
    const ticketId = active.id;
    const tempId = "tmp-" + Date.now();
    setDraft("");
    setAttachment(null);
    setReplyTo(null);
    setError("");
    setSending(true);
    // The chosen file shows in its bubble straight away and only uploads now.
    const temp: ReportTicketMessage = {
      id: tempId,
      report_id: ticketId,
      author_id: me,
      author_role: role,
      body,
      created_at: new Date().toISOString(),
      reply_to_id: answered?.id ?? null,
      ...(pending
        ? {
            attachment_path: pending.previewUrl,
            attachment_name: pending.name,
            attachment_mime: pending.mime,
            attachment_size: pending.size,
            uploading: { loaded: 0, total: pending.size },
          }
        : {}),
      pending: true,
    };
    client.setQueryData<ReportTicketMessage[]>(messagesKey, (old) => [...(old ?? []), temp]);
    function fail(message: string) {
      client.setQueryData<ReportTicketMessage[]>(messagesKey, (old) =>
        (old ?? []).filter((item) => item.id !== tempId),
      );
      setDraft(body);
      setAttachment(pending);
      setReplyTo(answered);
      setError(message);
    }
    try {
      let uploaded: ChatAttachment | null = null;
      if (pending) {
        uploaded = await uploadChatAttachment(
          pending.file,
          { kind: "report", id: ticketId },
          (progress) => {
            client.setQueryData<ReportTicketMessage[]>(messagesKey, (old) =>
              (old ?? []).map((item) =>
                item.id === tempId ? { ...item, uploading: progress } : item,
              ),
            );
          },
        );
        client.setQueryData<ReportTicketMessage[]>(messagesKey, (old) =>
          (old ?? []).map((item) =>
            item.id === tempId ? { ...item, uploading: null, attachment_path: uploaded!.path } : item,
          ),
        );
      }
      const { error: failure } = await db.from("course_report_messages").insert({
        report_id: ticketId,
        author_id: me,
        author_role: role,
        body,
        reply_to_id: answered?.id ?? null,
        ...(uploaded
          ? {
              attachment_path: uploaded.path,
              attachment_name: uploaded.name,
              attachment_mime: uploaded.mime,
              attachment_size: uploaded.size,
            }
          : {}),
      });
      if (failure) {
        fail(
          /course_report_messages|schema cache|does not exist/i.test(failure.message)
            ? "Replies need the newest database migration applied."
            : failure.message,
        );
        return;
      }
      releasePendingAttachment(pending);
      void client.invalidateQueries({ queryKey: messagesKey });
      void client.invalidateQueries({ queryKey: ["report-ticket-previews"] });
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not upload this file.");
    } finally {
      setSending(false);
    }
  }

  const term = search.trim().toLowerCase();
  const visible = tickets
    .filter((ticket) => {
      if (!term) return true;
      return [
        ticket.title,
        ticket.summary,
        plainText(ticket.body),
        ticket.course_title,
        staff ? memberDisplayName(ticket.member) : "",
        previews.data?.last[ticket.id]?.body ?? "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    })
    .sort((left, right) => lastReplyAt(right).localeCompare(lastReplyAt(left)));

  function preview(ticket: ReportTicket) {
    const last = previews.data?.last[ticket.id];
    if (last) {
      const mine = last.author_role === (staff ? "admin" : "member");
      return `${mine ? "You: " : staff ? "" : "NGABO team: "}${chatPreviewText(last.body, last.attachment_name)}`;
    }
    return ticket.summary || plainText(ticket.body) || "No replies yet";
  }

  return (
    <>
      <section className="chat-inbox">
        <div className="chat-toolbar">
          <label className="chat-search">
            <Search size={16} />
            <input
              aria-label="Search report tickets"
              placeholder="Search report tickets"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {onCompose && (
            <button type="button" className="chat-new" onClick={onCompose}>
              <Plus size={17} aria-hidden="true" />
              <span>{composeLabel}</span>
            </button>
          )}
        </div>

        {isPending ? (
          <ul className="chat-list" aria-busy="true">
            {[0, 1, 2].map((index) => (
              <li key={index} className="chat-row chat-skeleton" />
            ))}
          </ul>
        ) : errorMessage ? (
          <div className="chat-empty">
            <p role="alert">{errorMessage}</p>
            {onRetry && (
              <button type="button" className="chat-new" onClick={onRetry}>
                <span>Try again</span>
              </button>
            )}
          </div>
        ) : !tickets.length ? (
          <div className="chat-empty">
            <p>
              {staff
                ? "No report tickets yet. Write the first one for a member who finished a course."
                : "When you complete a course, the NGABO team writes a report ticket for you here."}
            </p>
            {onCompose && (
              <button type="button" className="chat-new" onClick={onCompose}>
                <Plus size={17} aria-hidden="true" />
                <span>{composeLabel}</span>
              </button>
            )}
          </div>
        ) : !visible.length ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No report tickets match this search.
          </p>
        ) : (
          <ul className="chat-list">
            {visible.map((ticket) => {
              const replies = previews.data?.all[ticket.id] ?? [];
              // Replies stay counted until the viewer answers in this ticket.
              const unread = me
                ? unreadUntilReply(replies, (reply) => reply.author_id === me)
                : 0;
              return (
                <li key={ticket.id}>
                  <button
                    type="button"
                    className={`chat-row w-full text-left ${unread ? "is-unread" : ""}`}
                    onClick={() => open(ticket)}
                  >
                    <ChatAvatar
                      label={staff ? memberDisplayName(ticket.member) : ticket.title}
                      icon={staff ? undefined : ClipboardList}
                    />
                    <span className="chat-row-main">
                      <span className="chat-row-top">
                        <strong>{ticket.title}</strong>
                        <time>{chatTime(lastReplyAt(ticket))}</time>
                      </span>
                      {staff && (
                        <span className="chat-row-subtitle">{memberDisplayName(ticket.member)}</span>
                      )}
                      <span className="chat-row-preview">{preview(ticket)}</span>
                    </span>
                    {unread > 0 && (
                      <span
                        className="chat-unread-count"
                        aria-label={`${unread} unread ${unread === 1 ? "reply" : "replies"}`}
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {active && (
        <ChatRoomShell
          onBack={() => {
            setActiveId(null);
            setDraft("");
            setError("");
          }}
          title={active.title}
          subtitle={
            <>
              {staff ? memberDisplayName(active.member) : (active.course_title ?? "General progress")}
              <span className="chat-status-inline"> · {formatRecordDate(active.created_at)}</span>
            </>
          }
          avatar={
            <ChatAvatar
              label={staff ? memberDisplayName(active.member) : active.title}
              icon={staff ? undefined : ClipboardList}
            />
          }
          actions={
            staff ? (
              <span className="chat-room-actions">
                {onEdit && (
                  <button
                    type="button"
                    className="chat-close-button"
                    aria-label="Edit this report ticket"
                    onClick={() => onEdit(active)}
                  >
                    <Pencil size={15} />
                    <span>Edit</span>
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    className="chat-close-button"
                    aria-label="Delete this report ticket"
                    onClick={() => onDelete(active)}
                  >
                    <Trash2 size={15} />
                    <span>Delete</span>
                  </button>
                )}
              </span>
            ) : undefined
          }
          composer={
            <div className="chat-composer-stack">
              {replyTo && (
                <ReplyBar
                  reply={ticketQuote(replyTo, messages.data ?? [], active, staff)}
                  onCancel={() => setReplyTo(null)}
                />
              )}
              <form className="chat-composer" onSubmit={send}>
                <AttachmentPicker
                  scope={{ kind: "report", id: active.id }}
                  value={attachment}
                  onChange={setAttachment}
                  disabled={sending}
                />
                <textarea
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={1}
                  maxLength={5000}
                  placeholder={staff ? "Reply to the member" : "Reply to the NGABO team"}
                  aria-label={staff ? "Reply to the member" : "Reply to the NGABO team"}
                />
                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !attachment)}
                  aria-label="Send message"
                >
                  <Send size={18} />
                </button>
              </form>
            </div>
          }
        >
          <div className="chat-bubble is-theirs is-report">
            <span className="chat-sender">NGABO team</span>
            <strong className="chat-report-title">{active.title}</strong>
            <span className="chat-report-meta">
              {active.performance && (
                <span className={performanceTagClass(active.performance)}>
                  {active.performance}
                </span>
              )}
              <span className="chat-row-tag">{active.course_title ?? "General progress"}</span>
            </span>
            {active.summary && <p className="chat-report-summary">{active.summary}</p>}
            {active.body && (
              <div className="chat-report-body" dangerouslySetInnerHTML={{ __html: active.body }} />
            )}
            <time className="chat-time">{chatTime(active.created_at)}</time>
          </div>

          {messages.isPending ? (
            <p className="m-auto text-sm text-muted-foreground">Loading replies…</p>
          ) : messages.isError ? (
            <p className="m-auto text-sm text-destructive">Could not load the replies.</p>
          ) : (
            (messages.data ?? []).map((message, index, list) => {
              const fromTeam = message.author_role === "admin";
              // On the team side each administrator is their own sender: replies from
              // another admin sit on the left, never alongside your own on the right.
              const mine = staff
                ? message.author_id
                  ? message.author_id === me
                  : fromTeam
                : !fromTeam;
              const previous = list[index - 1];
              const newDay =
                !previous ||
                new Date(previous.created_at).toDateString() !==
                  new Date(message.created_at).toDateString();
              return (
                <div key={message.id} className="contents">
                  {newDay && <ChatDay value={message.created_at} />}
                  <MessageBubble
                    mine={mine}
                    sender={
                      fromTeam ? "NGABO team" : staff ? memberDisplayName(active.member) : undefined
                    }
                    body={message.body}
                    createdAt={message.created_at}
                    pending={message.pending}
                    attachment={message}
                    messageId={message.id}
                    replyTo={
                      message.reply_to_id
                        ? ticketQuote(message, messages.data ?? [], active, staff)
                        : null
                    }
                    onReply={() => startReply(message)}
                  />
                </div>
              );
            })
          )}
          <div ref={endRef} />
          {error && (
            <p role="alert" className="chat-banner">
              {error}
            </p>
          )}
        </ChatRoomShell>
      )}
    </>
  );
}
