import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ChatDay, MessageBubble } from "./chat-kit";
import { AttachmentPicker } from "./chat-attachment";
import { chatPreviewText, type ChatAttachment, type ChatAttachmentMeta } from "./chat-attachments";
import { loadChatReads, markChatRead, onChatReadsChange, unreadCount } from "./chat-reads";

const db = supabase as any;
export type ChatGroup = {
  id: string;
  name: string;
  description: string;
  joined: boolean;
  last?: { body: string; attachment_name?: string | null; created_at: string };
  messages?: Array<{ body: string; attachment_name?: string | null; created_at: string; user_id: string }>;
};
type Message = { id: string; user_id: string; body: string; created_at: string; pending?: boolean } & ChatAttachmentMeta;

function shortTime(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export const chatGroupsQuery = {
  queryKey: ["chat-groups"],
  staleTime: 15_000,
  refetchInterval: 20_000,
  queryFn: async (): Promise<ChatGroup[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Sign in again.");
    const [{ data: all, error: a }, { data: mine, error: m }] = await Promise.all([
      db.from("network_groups").select("id,name,description").eq("is_active", true).order("name"),
      db.from("network_group_members").select("group_id").eq("user_id", user.id),
    ]);
    if (a || m) throw a || m;
    const joined = new Set((mine ?? []).map((x: any) => x.group_id));
    const ids = [...joined];
    const last = new Map<string, { body: string; attachment_name?: string | null; created_at: string }>();
    const byGroup = new Map<string, Array<{ body: string; attachment_name?: string | null; created_at: string; user_id: string }>>();
    if (ids.length) {
      const { data } = await db.from("network_group_messages").select("group_id,body,attachment_name,created_at,user_id").in("group_id", ids).order("created_at", { ascending: false }).limit(300);
      for (const r of data ?? []) {
        if (!last.has(r.group_id)) last.set(r.group_id, r);
        byGroup.set(r.group_id, [...(byGroup.get(r.group_id) ?? []), r]);
      }
    }
    return (all ?? []).map((g: any) => ({ ...g, joined: joined.has(g.id), last: last.get(g.id), messages: byGroup.get(g.id) ?? [] }))
      .sort((x: ChatGroup, y: ChatGroup) => Number(y.joined) - Number(x.joined) || (y.last?.created_at ?? "").localeCompare(x.last?.created_at ?? ""));
  },
};

export function ChatList() {
  const client = useQueryClient();
  const groups = useQuery(chatGroupsQuery);
  const [me, setMe] = useState<string | null>(null);
  const [reads, setReads] = useState(() => loadChatReads());
  useEffect(() => onChatReadsChange(() => setReads(loadChatReads())), []);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null)); }, []);
  async function join(id: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await db.from("network_group_members").insert({ group_id: id, user_id: user.id });
    if (error && error.code !== "23505") { window.alert(error.message); return; }
    await client.invalidateQueries({ queryKey: ["chat-groups"] });
  }
  if (groups.isPending) return <ul className="chat-list" aria-busy="true">{[0, 1, 2].map(i => <li key={i} className="chat-row chat-skeleton" />)}</ul>;
  if (groups.isError) return <p role="alert" className="py-8 text-sm text-destructive">Chats could not be loaded. Refresh and try again.</p>;
  if (!groups.data.length) return <p className="py-10 text-center text-sm text-muted-foreground">No chats yet. Check back soon.</p>;
  return (
    <ul className="chat-list">
      {groups.data.map(g => {
        const unread = g.joined ? unreadCount(g.messages ?? [], reads[g.id], me) : 0;
        return (
        <li key={g.id}>
          {g.joined ? (
            <Link to="/dashboard/network/$groupId" params={{ groupId: g.id }} preload="intent" className={`chat-row ${unread ? "is-unread" : ""}`}>
              <span className="chat-avatar"><UsersRound size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <strong className="truncate">{g.name}</strong>
                  {g.last && <time className="shrink-0 text-xs text-muted-foreground">{shortTime(g.last.created_at)}</time>}
                </span>
                <span className="block truncate text-sm text-muted-foreground">{chatPreviewText(g.last?.body, g.last?.attachment_name) || "No messages yet"}</span>
              </span>
              {unread > 0 && <span className="chat-unread-count" aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`}>{unread > 99 ? "99+" : unread}</span>}
            </Link>
          ) : (
            <div className="chat-row">
              <span className="chat-avatar"><UsersRound size={18} /></span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{g.name}</strong>
                <span className="block truncate text-sm text-muted-foreground">{g.description || "Group chat"}</span>
              </span>
              <button type="button" className="chat-join" onClick={() => void join(g.id)}>Join</button>
            </div>
          )}
        </li>
        );
      })}
    </ul>
  );
}

export function ChatRoom({ groupId }: { groupId: string }) {
  const client = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const key = ["chat-messages", groupId];
  const groups = useQuery(chatGroupsQuery);
  const group = groups.data?.find(g => g.id === groupId);
  const messages = useQuery({
    queryKey: key,
    staleTime: 5_000,
    refetchInterval: 8_000,
    queryFn: async (): Promise<Message[]> => {
      const { data, error } = await db.from("network_group_messages").select("id,user_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size").eq("group_id", groupId).order("created_at", { ascending: false }).limit(150);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null)); }, []);
  useEffect(() => {
    const ch = supabase.channel("chat-" + groupId).on("postgres_changes", { event: "INSERT", schema: "public", table: "network_group_messages", filter: "group_id=eq." + groupId }, () => void client.invalidateQueries({ queryKey: key })).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [groupId, client]);
  useLayoutEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.data?.length]);

  // Reading the room clears its unread count for this browser.
  const latestMessageAt = messages.data?.[messages.data.length - 1]?.created_at;
  useEffect(() => {
    if (latestMessageAt) markChatRead(groupId, latestMessageAt);
  }, [groupId, latestMessageAt]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const body = draft.trim();
    if (!me || (!body && !attachment)) return;
    const files = attachment;
    setDraft("");
    setAttachment(null);
    const temp: Message = {
      id: "tmp-" + Date.now(), user_id: me, body, created_at: new Date().toISOString(), pending: true,
      ...(files ? { attachment_path: files.path, attachment_name: files.name, attachment_mime: files.mime, attachment_size: files.size } : {}),
    };
    client.setQueryData<Message[]>(key, old => [...(old ?? []), temp]);
    const { error } = await db.from("network_group_messages").insert({
      group_id: groupId, user_id: me, body,
      ...(files ? { attachment_path: files.path, attachment_name: files.name, attachment_mime: files.mime, attachment_size: files.size } : {}),
    });
    if (error) {
      client.setQueryData<Message[]>(key, old => (old ?? []).filter(m => m.id !== temp.id));
      setDraft(body);
      setAttachment(files);
      window.alert(error.message);
      return;
    }
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: ["chat-groups"] });
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }

  const list = messages.data ?? [];
  return (
    <div className="chat-room">
      <header className="chat-room-head">
        <Link to="/dashboard/network" className="chat-back" aria-label="Back to chats"><ArrowLeft size={20} /></Link>
        <span className="chat-avatar"><UsersRound size={18} /></span>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold">{group?.name ?? "Chat"}</h1>
          <p className="truncate text-xs text-muted-foreground">{group?.description || "Group chat"}</p>
        </div>
      </header>
      <div className="chat-scroll" aria-live="polite">
        {messages.isPending ? <p className="m-auto text-sm text-muted-foreground">Loading…</p>
          : messages.isError ? <p className="m-auto text-sm text-destructive">Could not load messages.</p>
          : !list.length ? <p className="m-auto text-sm text-muted-foreground">Say hello to start the conversation.</p>
          : list.map((m, i) => {
            const mine = m.user_id === me;
            const prev = list[i - 1];
            const grouped = prev && prev.user_id === m.user_id;
            const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
            return (
              <div key={m.id} className="contents">
                {newDay && <ChatDay value={m.created_at} />}
                <MessageBubble
                  mine={mine}
                  sender={!mine && !(grouped && !newDay) ? "Member" : undefined}
                  body={m.body}
                  createdAt={m.created_at}
                  pending={m.pending}
                  attachment={m}
                />
              </div>
            );
          })}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="chat-composer">
        <AttachmentPicker scope={{ kind: "group", id: groupId }} value={attachment} onChange={setAttachment} />
        <textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={onKey} rows={1} maxLength={3000} placeholder="Message" aria-label="Message" />
        <button type="submit" disabled={!draft.trim() && !attachment} aria-label="Send message"><Send size={18} /></button>
      </form>
    </div>
  );
}
