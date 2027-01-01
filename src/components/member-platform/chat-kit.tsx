import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Lock, Search, Send, UsersRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { unreadUntilReply } from "./chat-reads";
import { AttachmentPicker, MessageAttachment } from "./chat-attachment";
import { ChatVideoPreview } from "./chat-video";
import { videoLink } from "@/lib/video-links";
import {
  chatPreviewText,
  releasePendingAttachment,
  uploadChatAttachment,
  type ChatAttachment,
  type ChatAttachmentMeta,
  type PendingChatAttachment,
} from "./chat-attachments";
import { SwipeToReply } from "./swipe-to-reply";
import { LetterShareCard } from "./letter-share-card";
import { CourseShareCard } from "./course-share-card";
import { parseLetterShareToken } from "@/lib/letter-shares";
import { parseCourseShareToken } from "@/lib/course-shares";
import "./chat-app.css";

const db = supabase as any;

/* ------------------------------------------------------------------ */
/* Text with links and previews                                        */
/* ------------------------------------------------------------------ */

const urlPattern = /(?:https?:\/\/|www\.)[^\s<>()]+/gi;

type TextPart = { text: string; href?: string };

export function splitMessageLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(urlPattern)) {
    const index = match.index ?? 0;
    const raw = match[0].replace(/[.,!?;:]+$/, "");
    if (index > last) parts.push({ text: text.slice(last, index) });
    parts.push({ text: raw, href: raw.startsWith("http") ? raw : `https://${raw}` });
    const trailing = match[0].slice(raw.length);
    if (trailing) parts.push({ text: trailing });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

function LinkPreview({ href }: { href: string }) {
  let host = href;
  try { host = new URL(href).hostname.replace(/^www\./, ""); } catch { /* keep the raw href */ }
  return (
    <a className="chat-preview" href={href} target="_blank" rel="noopener noreferrer nofollow">
      <img className="chat-preview-favicon" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`} alt="" loading="lazy" />
      <span className="chat-preview-text">
        <strong>{host}</strong>
        <span>{href.replace(/^https?:\/\//, "")}</span>
      </span>
      <ExternalLink size={14} className="chat-preview-open" aria-hidden="true" />
    </a>
  );
}

export function ChatText({ body }: { body: string }) {
  const parts = splitMessageLinks(body);
  const firstLink = parts.find(part => part.href)?.href;
  return (
    <span className="chat-text">
      <span className="whitespace-pre-wrap break-words">
        {parts.map((part, index) => part.href
          ? <a key={index} className="chat-link" href={part.href} target="_blank" rel="noopener noreferrer nofollow">{part.text}</a>
          : <span key={index}>{part.text}</span>)}
      </span>
      {firstLink && (videoLink(firstLink)
        ? <ChatVideoPreview href={firstLink} />
        : <LinkPreview href={firstLink} />)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

export function chatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function chatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function initialsOf(value: string) {
  return value.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "N";
}

export function ChatAvatar({ label, icon }: { label?: string | undefined; icon?: typeof UsersRound | undefined }) {
  if (icon) { const Icon = icon; return <span className="chat-avatar"><Icon size={18} /></span>; }
  return <span className="chat-avatar is-initials" aria-hidden="true">{initialsOf(label ?? "N")}</span>;
}

export function ChatRoomShell({
  onBack,
  title,
  subtitle,
  avatar,
  meta,
  actions,
  banner,
  children,
  composer,
}: {
  onBack: () => void;
  title: string;
  subtitle?: ReactNode;
  avatar: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  banner?: ReactNode;
  children: ReactNode;
  composer?: ReactNode;
}) {
  useEffect(() => {
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") onBack(); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onBack]);
  useEffect(() => {
    // A chat room covers the workspace, so the floating support launcher must not sit over its composer.
    document.documentElement.classList.add("chat-room-open");
    return () => document.documentElement.classList.remove("chat-room-open");
  }, []);
  return (
    <div className="chat-room" role="dialog" aria-modal="true" aria-label={title}>
      <header className="chat-room-head">
        <button type="button" className="chat-back" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={20} /></button>
        {avatar}
        <div className="chat-room-title">
          <h1 className="truncate">{title}</h1>
          {subtitle && <p className="truncate">{subtitle}</p>}
        </div>
        {meta && <span className="chat-room-status">{meta}</span>}
        {actions}
      </header>
      {banner}
      <div className="chat-scroll" aria-live="polite">{children}</div>
      {composer}
    </div>
  );
}

export function ChatDay({ value }: { value: string }) {
  return <p className="chat-day">{new Date(value).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</p>;
}

/** The message a reply answers, shown as a quote above the answer. */
export type ChatReply = {
  id: string;
  author: string;
  body: string;
  attachmentName?: string | null | undefined;
  /** The original is no longer in the loaded conversation. */
  missing?: boolean | undefined;
};

export function replySummary(reply: ChatReply) {
  return reply.missing ? "Earlier message" : chatPreviewText(reply.body, reply.attachmentName) || "Message";
}

/** Scrolls to the quoted message and flashes it, so a reply's target is unmistakable. */
export function jumpToMessage(id: string) {
  const element = document.getElementById(`msg-${id}`);
  if (!element) return;
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.classList.add("is-highlighted");
  window.setTimeout(() => element.classList.remove("is-highlighted"), 1400);
}

export function ReplyBar({ reply, onCancel }: { reply: ChatReply; onCancel: () => void }) {
  return (
    <div className="chat-reply-bar">
      <div className="chat-reply-bar-text">
        <strong>Replying to {reply.author}</strong>
        <span>{replySummary(reply)}</span>
      </div>
      <button type="button" className="chat-reply-bar-close" aria-label="Cancel reply" onClick={onCancel}>
        <X size={15} />
      </button>
    </div>
  );
}

export function MessageBubble({
  mine,
  sender,
  body,
  createdAt,
  pending = false,
  attachment,
  replyTo = null,
  onReply,
  messageId,
}: {
  mine: boolean;
  sender?: string | undefined;
  body: string;
  createdAt: string;
  pending?: boolean | undefined;
  attachment?: ChatAttachmentMeta | undefined;
  replyTo?: ChatReply | null | undefined;
  onReply?: (() => void) | undefined;
  messageId?: string | undefined;
}) {
  const shareToken = parseLetterShareToken(body);
  const courseToken = shareToken ? null : parseCourseShareToken(body);
  const quote = replyTo ? (
    replyTo.missing ? (
      <span className="chat-quote">
        <span className="chat-quote-author">{replyTo.author}</span>
        <span className="chat-quote-text">{replySummary(replyTo)}</span>
      </span>
    ) : (
      <button
        type="button"
        className="chat-quote"
        onClick={() => jumpToMessage(replyTo.id)}
        aria-label={`Go to the message this answers, from ${replyTo.author}`}
      >
        <span className="chat-quote-author">{replyTo.author}</span>
        <span className="chat-quote-text">{replySummary(replyTo)}</span>
      </button>
    )
  ) : null;

  return (
    <SwipeToReply onReply={onReply} className={mine ? "is-mine" : "is-theirs"}>
      <div
        id={messageId ? `msg-${messageId}` : undefined}
        className={`chat-bubble ${mine ? "is-mine" : "is-theirs"}`}
      >
        {!mine && sender && <span className="chat-sender">{sender}</span>}
        {quote}
        {attachment?.attachment_path && <MessageAttachment attachment={attachment} />}
        {shareToken ? (
          <LetterShareCard token={shareToken} />
        ) : courseToken ? (
          <CourseShareCard token={courseToken} />
        ) : body.trim() ? (
          <ChatText body={body} />
        ) : null}
        <time className="chat-time">{pending ? "Sending…" : new Date(createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
      </div>
    </SwipeToReply>
  );
}

/* ------------------------------------------------------------------ */
/* Community group chats (member, admin and support dashboards)        */
/* ------------------------------------------------------------------ */

type NetworkGroup = {
  id: string;
  name: string;
  description: string;
  is_private?: boolean;
  created_at?: string;
  last?: { body: string; attachment_name?: string | null; created_at: string };
  messages?: Array<{ body: string; attachment_name?: string | null; created_at: string; user_id: string }>;
};
type NetworkMessage = {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
  pending?: boolean;
  reply_to_id?: string | null;
} & ChatAttachmentMeta;

const groupsKey = ["chat-kit-groups"];

type SenderNames = Record<string, string>;

// Messages carry a user id rather than a name, so the sender's name is looked up
// once per conversation. Only the profiles the viewer may read come back.
function useSenderNames(ids: string[]) {
  const key = [...ids].sort().join(",");
  return useQuery({
    queryKey: ["chat-sender-names", key],
    enabled: ids.length > 0,
    staleTime: 300_000,
    queryFn: async (): Promise<SenderNames> => {
      const { data } = await db.from("member_profiles").select("user_id,first_name,last_name").in("user_id", ids);
      const names: SenderNames = {};
      for (const row of data ?? []) {
        const name = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
        if (name) names[row.user_id] = name;
      }
      return names;
    },
  });
}

// Group messages carry a user id rather than a name, so a quote is attributed the
// same way the bubbles are.
export function groupQuote(message: NetworkMessage, viewer: string | null, names?: SenderNames): ChatReply {
  return {
    id: message.id,
    author: message.user_id === viewer ? "You" : names?.[message.user_id] ?? "Member",
    body: message.body,
    attachmentName: message.attachment_name,
  };
}

/** The quote shown on a message that answers another one. */
export function groupReply(
  message: NetworkMessage,
  conversation: NetworkMessage[],
  viewer: string | null,
  names?: SenderNames,
): ChatReply {
  const original = conversation.find(item => item.id === message.reply_to_id);
  if (!original) return { id: message.reply_to_id ?? "", author: "Member", body: "", missing: true };
  return groupQuote(original, viewer, names);
}

export function GroupChatWorkspace({
  heading = "Group chats",
  detail,
  actions,
  roomActions,
}: {
  heading?: string;
  detail?: string;
  /** Buttons beside the search, such as creating a group. */
  actions?: ReactNode;
  /** Extra buttons in an open conversation's header. */
  roomActions?: (group: { id: string; name: string; is_private?: boolean | undefined }) => ReactNode;
}) {
  const client = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<PendingChatAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<NetworkMessage | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const groups = useQuery({
    queryKey: groupsKey,
    refetchInterval: 20_000,
    queryFn: async (): Promise<NetworkGroup[]> => {
      const { data, error } = await db.from("network_groups").select("*").eq("is_active", true).order("name");
      if (error) throw error;
      const ids = (data ?? []).map((group: { id: string }) => group.id);
      const last = new Map<string, { body: string; attachment_name?: string | null; created_at: string }>();
      const byGroup = new Map<string, Array<{ body: string; attachment_name?: string | null; created_at: string; user_id: string }>>();
      if (ids.length) {
        const { data: rows } = await db.from("network_group_messages").select("group_id,body,attachment_name,created_at,user_id").in("group_id", ids).order("created_at", { ascending: false }).limit(300);
        for (const row of rows ?? []) {
          if (!last.has(row.group_id)) last.set(row.group_id, row);
          byGroup.set(row.group_id, [...(byGroup.get(row.group_id) ?? []), row]);
        }
      }
      return (data ?? [])
        .map((group: NetworkGroup) => ({ ...group, last: last.get(group.id), messages: byGroup.get(group.id) ?? [] }))
        .sort((left: NetworkGroup, right: NetworkGroup) => (right.last?.created_at ?? "").localeCompare(left.last?.created_at ?? ""));
    },
  });

  const active = groups.data?.find(group => group.id === selected) ?? null;
  const messagesKey = useMemo(() => ["chat-kit-messages", selected], [selected]);
  const messages = useQuery({
    queryKey: messagesKey,
    enabled: Boolean(selected),
    staleTime: 5_000,
    refetchInterval: 8_000,
    queryFn: async (): Promise<NetworkMessage[]> => {
      const { data, error } = await db.from("network_group_messages").select("id,user_id,body,created_at,reply_to_id,attachment_path,attachment_name,attachment_mime,attachment_size").eq("group_id", selected).order("created_at", { ascending: false }).limit(150);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });

  const senderIds = useMemo(
    () => [...new Set((messages.data ?? []).map(message => message.user_id))].filter(Boolean),
    [messages.data],
  );
  const names = useSenderNames(senderIds).data ?? {};

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null)); }, []);
  useEffect(() => {
    if (!selected) return;
    const channel = supabase.channel("chat-kit-" + selected)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "network_group_messages", filter: "group_id=eq." + selected }, () => void client.invalidateQueries({ queryKey: messagesKey }))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [selected, client, messagesKey]);
  useLayoutEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.data?.length, selected]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    const groupId = selected;
    if (!me || !groupId || sending || (!body && !attachment)) return;
    const pending = attachment;
    const answered = replyTo;
    const tempId = "tmp-" + Date.now();
    setDraft("");
    setAttachment(null);
    setReplyTo(null);
    setSending(true);
    // The chosen file shows in its bubble straight away and only uploads now.
    const temp: NetworkMessage = {
      id: tempId, user_id: me, body, created_at: new Date().toISOString(), pending: true,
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
    };
    client.setQueryData<NetworkMessage[]>(messagesKey, old => [...(old ?? []), temp]);
    function fail(message: string) {
      client.setQueryData<NetworkMessage[]>(messagesKey, old => (old ?? []).filter(item => item.id !== tempId));
      setDraft(body);
      setAttachment(pending);
      setReplyTo(answered);
      window.alert(message);
    }
    try {
      let uploaded: ChatAttachment | null = null;
      if (pending) {
        uploaded = await uploadChatAttachment(pending.file, { kind: "group", id: groupId }, progress => {
          client.setQueryData<NetworkMessage[]>(messagesKey, old =>
            (old ?? []).map(item => (item.id === tempId ? { ...item, uploading: progress } : item)),
          );
        });
        client.setQueryData<NetworkMessage[]>(messagesKey, old =>
          (old ?? []).map(item =>
            item.id === tempId ? { ...item, uploading: null, attachment_path: uploaded!.path } : item,
          ),
        );
      }
      const { error } = await db.from("network_group_messages").insert({
        group_id: groupId, user_id: me, body,
        reply_to_id: answered?.id ?? null,
        ...(uploaded ? { attachment_path: uploaded.path, attachment_name: uploaded.name, attachment_mime: uploaded.mime, attachment_size: uploaded.size } : {}),
      });
      if (error) {
        fail(error.message);
        return;
      }
      releasePendingAttachment(pending);
      void client.invalidateQueries({ queryKey: messagesKey });
      void client.invalidateQueries({ queryKey: groupsKey });
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not upload this file.");
    } finally {
      setSending(false);
    }
  }
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); }
  }
  function startReply(message: NetworkMessage) {
    setReplyTo(message);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  const list = messages.data ?? [];
  // A member in many groups searches them by name, description or last message.
  const term = search.trim().toLowerCase();
  const visibleGroups = term
    ? (groups.data ?? []).filter(group =>
        [group.name, group.description, group.last?.body ?? ""].join(" ").toLowerCase().includes(term),
      )
    : (groups.data ?? []);

  return (
    <>
      <section>
        <div className="chat-list-head">
          <div><h2>{heading}</h2><p>{detail ?? `${groups.data?.length ?? 0} active ${groups.data?.length === 1 ? "group" : "groups"}`}</p></div>
        </div>
        {((groups.data?.length ?? 0) > 0 || actions) && (
          <div className="chat-toolbar">
            {(groups.data?.length ?? 0) > 0 && (
              <label className="chat-search">
                <Search size={16} />
                <input aria-label="Search group chats" placeholder="Search groups" value={search} onChange={event => setSearch(event.target.value)} />
              </label>
            )}
            {actions}
          </div>
        )}
        {groups.isPending ? <ul className="chat-list" aria-busy="true">{[0, 1, 2].map(index => <li key={index} className="chat-row chat-skeleton" />)}</ul>
          : groups.isError ? <p role="alert" className="py-8 text-sm text-destructive">Group chats could not be loaded. Refresh and try again.</p>
          : !groups.data?.length ? <p className="py-10 text-center text-sm text-muted-foreground">No active group chats yet.</p>
          : !visibleGroups.length ? <p className="py-10 text-center text-sm text-muted-foreground">No group chats match “{search}”.</p>
          : <ul className="chat-list">
            {visibleGroups.map(group => {
              // Messages from others stay counted until the member replies in the group.
              const unread = me
                ? unreadUntilReply(group.messages ?? [], message => message.user_id === me)
                : 0;
              return (
                <li key={group.id}>
                  <button type="button" className={`chat-row w-full text-left ${unread ? "is-unread" : ""}`} onClick={() => { setSelected(group.id); setDraft(""); setAttachment(null); setReplyTo(null); }}>
                    <ChatAvatar icon={UsersRound} />
                    <span className="chat-row-main">
                      <span className="chat-row-top">
                        <strong>
                          {group.name}
                          {group.is_private && <span className="chat-private-tag"><Lock size={10} />Private</span>}
                        </strong>
                        {group.last && <time>{chatTime(group.last.created_at)}</time>}
                      </span>
                      <span className="chat-row-preview">{chatPreviewText(group.last?.body, group.last?.attachment_name) || group.description || "No messages yet"}</span>
                    </span>
                    {unread > 0 && <span className="chat-unread-count" aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`}>{unread > 99 ? "99+" : unread}</span>}
                  </button>
                </li>
              );
            })}
          </ul>}
      </section>
      {active && (
        <ChatRoomShell
          onBack={() => { setSelected(null); setAttachment(null); setReplyTo(null); }}
          title={active.name}
          subtitle={active.description || "Community group chat"}
          avatar={<ChatAvatar icon={UsersRound} />}
          actions={roomActions?.(active)}
          composer={
            <div className="chat-composer-stack">
              {replyTo && (
                <ReplyBar reply={groupQuote(replyTo, me, names)} onCancel={() => setReplyTo(null)} />
              )}
              <form className="chat-composer" onSubmit={send}>
                <AttachmentPicker
                  scope={{ kind: "group", id: active.id }}
                  value={attachment}
                  onChange={setAttachment}
                  disabled={sending}
                />
                <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={onKey} rows={1} maxLength={3000} placeholder={replyTo ? `Reply to ${replyTo.user_id === me ? "your message" : "this message"}` : "Message"} aria-label="Group message" />
                <button type="submit" disabled={sending || (!draft.trim() && !attachment)} aria-label="Send message"><Send size={18} /></button>
              </form>
            </div>
          }
        >
          {messages.isPending ? <p className="m-auto text-sm text-muted-foreground">Loading…</p>
            : messages.isError ? <p className="m-auto text-sm text-destructive">Could not load messages.</p>
            : !list.length ? <p className="m-auto text-sm text-muted-foreground">Say hello to start the conversation.</p>
            : list.map((message, index) => {
              const mine = message.user_id === me;
              const previous = list[index - 1];
              const newDay = !previous || new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString();
              return (
                <div key={message.id} className="contents">
                  {newDay && <ChatDay value={message.created_at} />}
                  <MessageBubble
                    mine={mine}
                    sender={mine ? undefined : names[message.user_id] ?? "Member"}
                    body={message.body}
                    createdAt={message.created_at}
                    pending={message.pending}
                    attachment={message}
                    messageId={message.id}
                    replyTo={message.reply_to_id ? groupReply(message, list, me, names) : null}
                    onReply={() => startReply(message)}
                  />
                </div>
              );
            })}
          <div ref={endRef} />
        </ChatRoomShell>
      )}
    </>
  );
}

