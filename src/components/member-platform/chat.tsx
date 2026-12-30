import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Search, Send, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  ChatAvatar,
  ChatDay,
  ChatRoomShell,
  MessageBubble,
  ReplyBar,
  chatTime,
  groupQuote,
  groupReply,
} from "./chat-kit";
import { AttachmentPicker } from "./chat-attachment";
import { chatPreviewText, type ChatAttachment, type ChatAttachmentMeta } from "./chat-attachments";
import { loadChatReads, markChatRead, onChatReadsChange, unreadCount } from "./chat-reads";
import { chatGroupsQuery, type ChatGroup } from "./chat-groups.query";

const db = supabase as any;
type Message = {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
  pending?: boolean;
  reply_to_id?: string | null;
} & ChatAttachmentMeta;

export function ChatList() {
  const client = useQueryClient();
  const groups = useQuery(chatGroupsQuery);
  const [me, setMe] = useState<string | null>(null);
  const [reads, setReads] = useState(() => loadChatReads());
  const [search, setSearch] = useState("");
  useEffect(() => onChatReadsChange(() => setReads(loadChatReads())), []);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, []);
  async function join(id: string) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await db
      .from("network_group_members")
      .insert({ group_id: id, user_id: user.id });
    if (error && error.code !== "23505") {
      window.alert(error.message);
      return;
    }
    await client.invalidateQueries({ queryKey: ["chat-groups"] });
  }
  if (groups.isPending)
    return (
      <ul className="chat-list" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="chat-row chat-skeleton" />
        ))}
      </ul>
    );
  if (groups.isError)
    return (
      <p role="alert" className="py-8 text-sm text-destructive">
        Chats could not be loaded. Refresh and try again.
      </p>
    );
  if (!groups.data.length)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No chats yet. Check back soon.
      </p>
    );

  // A member in many conversations finds one by name, description or last message.
  const term = search.trim().toLowerCase();
  const visible = term
    ? groups.data.filter((g) =>
        [g.name, g.description, g.last?.body ?? ""].join(" ").toLowerCase().includes(term),
      )
    : groups.data;

  function row(g: ChatGroup) {
    const name = (
      <strong>
        {g.name}
        {g.is_private && (
          <span className="chat-private-tag">
            <Lock size={10} />
            Private
          </span>
        )}
      </strong>
    );
    if (!g.joined) {
      return (
        <li key={g.id}>
          <div className="chat-row">
            <ChatAvatar icon={UsersRound} />
            <span className="chat-row-main">
              <span className="chat-row-top">{name}</span>
              <span className="chat-row-preview">{g.description || "Group chat"}</span>
            </span>
            <button type="button" className="chat-join" onClick={() => void join(g.id)}>
              Join group
            </button>
          </div>
        </li>
      );
    }
    const unread = unreadCount(g.messages ?? [], reads[g.id], me);
    return (
      <li key={g.id}>
        <Link
          to="/dashboard/network/$groupId"
          params={{ groupId: g.id }}
          preload="intent"
          className={`chat-row ${unread ? "is-unread" : ""}`}
        >
          <ChatAvatar icon={UsersRound} />
          <span className="chat-row-main">
            <span className="chat-row-top">
              {name}
              {g.last && <time>{chatTime(g.last.created_at)}</time>}
            </span>
            <span className="chat-row-preview">
              {chatPreviewText(g.last?.body, g.last?.attachment_name) || "No messages yet"}
            </span>
          </span>
          {unread > 0 && (
            <span
              className="chat-unread-count"
              aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Link>
      </li>
    );
  }

  const joined = visible.filter((g) => g.joined);
  const discover = visible.filter((g) => !g.joined);

  return (
    <>
      <div className="chat-toolbar">
        <label className="chat-search">
          <Search size={16} />
          <input
            aria-label="Search groups"
            placeholder="Search groups"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>
      {!visible.length ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No groups match “{search}”.
        </p>
      ) : (
        <>
          {joined.length > 0 && (
            <section className="chat-section">
              <h2 className="chat-section-label">Your groups</h2>
              <ul className="chat-list">{joined.map(row)}</ul>
            </section>
          )}
          {discover.length > 0 && (
            <section className="chat-section">
              <h2 className="chat-section-label">Discover groups</h2>
              <ul className="chat-list">{discover.map(row)}</ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

export function ChatRoom({ groupId }: { groupId: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [me, setMe] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const key = ["chat-messages", groupId];
  const groups = useQuery(chatGroupsQuery);
  const group = groups.data?.find((g) => g.id === groupId);
  const messages = useQuery({
    queryKey: key,
    staleTime: 5_000,
    refetchInterval: 8_000,
    queryFn: async (): Promise<Message[]> => {
      const { data, error } = await db
        .from("network_group_messages")
        .select(
          "id,user_id,body,created_at,reply_to_id,attachment_path,attachment_name,attachment_mime,attachment_size",
        )
        .eq("group_id", groupId)
        .order("created_at", { ascending: false })
        .limit(150);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, []);
  useEffect(() => {
    const ch = supabase
      .channel("chat-" + groupId)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "network_group_messages",
          filter: "group_id=eq." + groupId,
        },
        () => void client.invalidateQueries({ queryKey: key }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [groupId, client]);
  useLayoutEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.data?.length]);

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
    const answered = replyTo;
    setDraft("");
    setAttachment(null);
    setReplyTo(null);
    const temp: Message = {
      id: "tmp-" + Date.now(),
      user_id: me,
      body,
      created_at: new Date().toISOString(),
      pending: true,
      reply_to_id: answered?.id ?? null,
      ...(files
        ? {
            attachment_path: files.path,
            attachment_name: files.name,
            attachment_mime: files.mime,
            attachment_size: files.size,
          }
        : {}),
    };
    client.setQueryData<Message[]>(key, (old) => [...(old ?? []), temp]);
    const { error } = await db.from("network_group_messages").insert({
      group_id: groupId,
      user_id: me,
      body,
      reply_to_id: answered?.id ?? null,
      ...(files
        ? {
            attachment_path: files.path,
            attachment_name: files.name,
            attachment_mime: files.mime,
            attachment_size: files.size,
          }
        : {}),
    });
    if (error) {
      client.setQueryData<Message[]>(key, (old) => (old ?? []).filter((m) => m.id !== temp.id));
      setDraft(body);
      setAttachment(files);
      setReplyTo(answered);
      window.alert(error.message);
      return;
    }
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: ["chat-groups"] });
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }
  function startReply(message: Message) {
    setReplyTo(message);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  const list = messages.data ?? [];
  return (
    <ChatRoomShell
      onBack={() => {
        void navigate({ to: "/dashboard/network" });
      }}
      title={group?.name ?? "Chat"}
      subtitle={group?.description || "Group chat"}
      avatar={<ChatAvatar icon={UsersRound} />}
      composer={
        <div className="chat-composer-stack">
          {replyTo && (
            <ReplyBar reply={groupQuote(replyTo, me)} onCancel={() => setReplyTo(null)} />
          )}
          <form className="chat-composer" onSubmit={send}>
            <AttachmentPicker
              scope={{ kind: "group", id: groupId }}
              value={attachment}
              onChange={setAttachment}
            />
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
              rows={1}
              maxLength={3000}
              placeholder={replyTo ? "Reply to this message" : "Message"}
              aria-label="Message"
            />
            <button type="submit" disabled={!draft.trim() && !attachment} aria-label="Send message">
              <Send size={18} />
            </button>
          </form>
        </div>
      }
    >
      {messages.isPending ? (
        <p className="m-auto text-sm text-muted-foreground">Loading…</p>
      ) : messages.isError ? (
        <p className="m-auto text-sm text-destructive">Could not load messages.</p>
      ) : !list.length ? (
        <p className="m-auto text-sm text-muted-foreground">Say hello to start the conversation.</p>
      ) : (
        list.map((m, i) => {
          const mine = m.user_id === me;
          const prev = list[i - 1];
          const grouped = prev && prev.user_id === m.user_id;
          const newDay =
            !prev ||
            new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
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
                messageId={m.id}
                replyTo={m.reply_to_id ? groupReply(m, list, me) : null}
                onReply={() => startReply(m)}
              />
            </div>
          );
        })
      )}
      <div ref={endRef} />
    </ChatRoomShell>
  );
}
