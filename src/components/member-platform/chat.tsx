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
import {
  chatPreviewText,
  releasePendingAttachment,
  uploadChatAttachment,
  type ChatAttachment,
  type ChatAttachmentMeta,
  type PendingChatAttachment,
} from "./chat-attachments";
import { unreadUntilReply } from "./chat-reads";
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
  const [search, setSearch] = useState("");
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
    // Messages from others stay counted until the member replies in the group.
    const unread = me
      ? unreadUntilReply(g.messages ?? [], (message) => message.user_id === me)
      : 0;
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
  const [attachment, setAttachment] = useState<PendingChatAttachment | null>(null);
  const [sending, setSending] = useState(false);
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

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const body = draft.trim();
    if (!me || sending || (!body && !attachment)) return;
    const pending = attachment;
    const answered = replyTo;
    const tempId = "tmp-" + Date.now();
    setDraft("");
    setAttachment(null);
    setReplyTo(null);
    setSending(true);
    // The chosen file shows in its bubble straight away and only uploads now.
    const temp: Message = {
      id: tempId,
      user_id: me,
      body,
      created_at: new Date().toISOString(),
      pending: true,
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
    client.setQueryData<Message[]>(key, (old) => [...(old ?? []), temp]);
    function fail(message: string) {
      client.setQueryData<Message[]>(key, (old) => (old ?? []).filter((m) => m.id !== tempId));
      setDraft(body);
      setAttachment(pending);
      setReplyTo(answered);
      window.alert(message);
    }
    try {
      let uploaded: ChatAttachment | null = null;
      if (pending) {
        uploaded = await uploadChatAttachment(
          pending.file,
          { kind: "group", id: groupId },
          (progress) => {
            client.setQueryData<Message[]>(key, (old) =>
              (old ?? []).map((m) => (m.id === tempId ? { ...m, uploading: progress } : m)),
            );
          },
        );
        client.setQueryData<Message[]>(key, (old) =>
          (old ?? []).map((m) =>
            m.id === tempId ? { ...m, uploading: null, attachment_path: uploaded!.path } : m,
          ),
        );
      }
      const { error } = await db.from("network_group_messages").insert({
        group_id: groupId,
        user_id: me,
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
      if (error) {
        fail(error.message);
        return;
      }
      releasePendingAttachment(pending);
      void client.invalidateQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: ["chat-groups"] });
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not upload this file.");
    } finally {
      setSending(false);
    }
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
              disabled={sending}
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
            <button type="submit" disabled={sending || (!draft.trim() && !attachment)} aria-label="Send message">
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
