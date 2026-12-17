import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Link2, Lock, MoreVertical, Send, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadChatReads, markChatRead, onChatReadsChange, unreadCount } from "./chat-reads";
import { AttachmentPicker, MessageAttachment } from "./chat-attachment";
import { chatPreviewText, type ChatAttachment, type ChatAttachmentMeta } from "./chat-attachments";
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

function youtubeId(href: string) {
  const match = href.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return match?.[1] ?? null;
}

function LinkPreview({ href }: { href: string }) {
  let host = href;
  try { host = new URL(href).hostname.replace(/^www\./, ""); } catch { /* keep the raw href */ }
  const videoId = youtubeId(href);
  return (
    <a className="chat-preview" href={href} target="_blank" rel="noopener noreferrer nofollow">
      {videoId
        ? <img className="chat-preview-thumb" src={`https://img.youtube.com/vi/${videoId}/hqdefault.jpg`} alt="" loading="lazy" />
        : <img className="chat-preview-favicon" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`} alt="" loading="lazy" />}
      <span className="chat-preview-text">
        <strong>{videoId ? "YouTube video" : host}</strong>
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
      {firstLink && <LinkPreview href={firstLink} />}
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

export function ChatRoomMenu({ actions }: { actions: Array<{ label: string; icon?: typeof Link2; onSelect: () => void; danger?: boolean }> }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(".chat-menu-wrap")) setOpen(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  if (!actions.length) return null;
  return (
    <div className="chat-menu-wrap" ref={wrapRef}>
      <button type="button" className="chat-icon-button" aria-label="Conversation actions" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <MoreVertical size={19} />
      </button>
      {open && <div className="chat-menu">
        {actions.map(({ label, icon: Icon = Link2, onSelect, danger }) => (
          <button key={label} type="button" className={danger ? "is-danger" : undefined} onClick={() => { setOpen(false); onSelect(); }}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>}
    </div>
  );
}

export function ChatRoomShell({
  onBack,
  title,
  subtitle,
  avatar,
  meta,
  actions,
  menu,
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
  menu?: ReactNode;
  banner?: ReactNode;
  children: ReactNode;
  composer?: ReactNode;
}) {
  useEffect(() => {
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") onBack(); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onBack]);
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
        {menu}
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

export function MessageBubble({
  mine,
  sender,
  body,
  createdAt,
  pending = false,
  attachment,
}: {
  mine: boolean;
  sender?: string | undefined;
  body: string;
  createdAt: string;
  pending?: boolean | undefined;
  attachment?: ChatAttachmentMeta | undefined;
}) {
  return (
    <div className={`chat-bubble ${mine ? "is-mine" : "is-theirs"}`}>
      {!mine && sender && <span className="chat-sender">{sender}</span>}
      {attachment?.attachment_path && <MessageAttachment attachment={attachment} />}
      {body.trim() ? <ChatText body={body} /> : null}
      <time className="chat-time">{pending ? "Sending…" : new Date(createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
    </div>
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
} & ChatAttachmentMeta;

const groupsKey = ["chat-kit-groups"];

export function GroupChatWorkspace({ heading = "Group chats", detail, manage }: { heading?: string; detail?: string; manage?: ReactNode }) {
  const client = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [reads, setReads] = useState(() => loadChatReads());
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => onChatReadsChange(() => setReads(loadChatReads())), []);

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
      const { data, error } = await db.from("network_group_messages").select("id,user_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size").eq("group_id", selected).order("created_at", { ascending: false }).limit(150);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null)); }, []);
  useEffect(() => {
    if (!selected) return;
    const channel = supabase.channel("chat-kit-" + selected)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "network_group_messages", filter: "group_id=eq." + selected }, () => void client.invalidateQueries({ queryKey: messagesKey }))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [selected, client, messagesKey]);
  useLayoutEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.data?.length, selected]);

  // Reading the room clears its unread count for this browser.
  const openMessages = messages.data ?? [];
  const latestOpenMessage = openMessages[openMessages.length - 1]?.created_at;
  useEffect(() => {
    if (!selected || !latestOpenMessage) return;
    markChatRead(selected, latestOpenMessage);
  }, [selected, latestOpenMessage]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if (!me || !selected || (!body && !attachment)) return;
    const files = attachment;
    setDraft("");
    setAttachment(null);
    const temp: NetworkMessage = {
      id: "tmp-" + Date.now(), user_id: me, body, created_at: new Date().toISOString(), pending: true,
      ...(files ? { attachment_path: files.path, attachment_name: files.name, attachment_mime: files.mime, attachment_size: files.size } : {}),
    };
    client.setQueryData<NetworkMessage[]>(messagesKey, old => [...(old ?? []), temp]);
    const { error } = await db.from("network_group_messages").insert({
      group_id: selected, user_id: me, body,
      ...(files ? { attachment_path: files.path, attachment_name: files.name, attachment_mime: files.mime, attachment_size: files.size } : {}),
    });
    if (error) {
      client.setQueryData<NetworkMessage[]>(messagesKey, old => (old ?? []).filter(item => item.id !== temp.id));
      setDraft(body);
      setAttachment(files);
      window.alert(error.message);
      return;
    }
    void client.invalidateQueries({ queryKey: messagesKey });
    void client.invalidateQueries({ queryKey: groupsKey });
  }
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); }
  }

  const list = messages.data ?? [];

  return (
    <>
      <section>
        <div className="chat-list-head">
          <div><h2>{heading}</h2><p>{detail ?? `${groups.data?.length ?? 0} active ${groups.data?.length === 1 ? "group" : "groups"}`}</p></div>
        </div>
        {groups.isPending ? <ul className="chat-list" aria-busy="true">{[0, 1, 2].map(index => <li key={index} className="chat-row chat-skeleton" />)}</ul>
          : groups.isError ? <p role="alert" className="py-8 text-sm text-destructive">Group chats could not be loaded. Refresh and try again.</p>
          : !groups.data?.length ? <p className="py-10 text-center text-sm text-muted-foreground">No active group chats yet.</p>
          : <ul className="chat-list">
            {groups.data.map(group => {
              const unread = unreadCount(group.messages ?? [], reads[group.id], me);
              return (
                <li key={group.id}>
                  <button type="button" className={`chat-row w-full text-left ${unread ? "is-unread" : ""}`} onClick={() => { setSelected(group.id); setDraft(""); setAttachment(null); }}>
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
      {manage}
      {active && (
        <ChatRoomShell
          onBack={() => { setSelected(null); setAttachment(null); }}
          title={active.name}
          subtitle={active.description || "Community group chat"}
          avatar={<ChatAvatar icon={UsersRound} />}
          composer={
            <form className="chat-composer" onSubmit={send}>
              <AttachmentPicker scope={{ kind: "group", id: active.id }} value={attachment} onChange={setAttachment} />
              <textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={onKey} rows={1} maxLength={3000} placeholder="Message" aria-label="Group message" />
              <button type="submit" disabled={!draft.trim() && !attachment} aria-label="Send message"><Send size={18} /></button>
            </form>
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
                  <MessageBubble mine={mine} sender={mine ? undefined : "Member"} body={message.body} createdAt={message.created_at} pending={message.pending} attachment={message} />
                </div>
              );
            })}
          <div ref={endRef} />
        </ChatRoomShell>
      )}
    </>
  );
}

