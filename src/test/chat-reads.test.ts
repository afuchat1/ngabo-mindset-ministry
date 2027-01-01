import { beforeEach, describe, expect, it } from "vitest";
import {
  loadChatReads,
  markChatRead,
  onChatReadsChange,
  supportTicketUnread,
  unreadCount,
  unreadUntilReply,
} from "@/components/member-platform/chat-reads";

const messages = [
  { id: "1", user_id: "member-a", created_at: "2026-12-17T09:00:00.000Z" },
  { id: "2", user_id: "me", created_at: "2026-12-17T09:05:00.000Z" },
  { id: "3", user_id: "member-b", created_at: "2026-12-17T09:10:00.000Z" },
  { id: "4", user_id: "member-b", created_at: "2026-12-17T09:15:00.000Z" },
];

describe("chat unread counts", () => {
  beforeEach(() => window.localStorage.clear());

  it("counts other people's messages after the last read marker", () => {
    expect(unreadCount(messages, "2026-12-17T09:00:00.000Z", "me")).toBe(2);
    expect(unreadCount(messages, "2026-12-17T09:10:00.000Z", "me")).toBe(1);
    expect(unreadCount(messages, "2026-12-17T09:15:00.000Z", "me")).toBe(0);
  });

  it("counts every message from other people when nothing has been read yet", () => {
    expect(unreadCount(messages, undefined, "me")).toBe(3);
  });

  it("keeps the newest read marker and tells the list to refresh", () => {
    let notifications = 0;
    const stop = onChatReadsChange(() => { notifications += 1; });
    markChatRead("group-1", "2026-12-17T09:10:00.000Z");
    markChatRead("group-1", "2026-12-17T09:00:00.000Z");
    stop();
    expect(loadChatReads()["group-1"]).toBe("2026-12-17T09:10:00.000Z");
    expect(notifications).toBe(1);
  });
});

describe("unread until reply", () => {
  const mine = (message: { user_id: string }) => message.user_id === "me";

  it("counts other people's messages after my last reply", () => {
    expect(unreadUntilReply(messages, mine)).toBe(2);
  });

  it("clears once I reply, and counts again when a new message arrives", () => {
    const replied = [
      ...messages,
      { id: "5", user_id: "me", created_at: "2026-12-17T09:20:00.000Z" },
    ];
    expect(unreadUntilReply(replied, mine)).toBe(0);
    const next = [
      ...replied,
      { id: "6", user_id: "member-b", created_at: "2026-12-17T09:25:00.000Z" },
    ];
    expect(unreadUntilReply(next, mine)).toBe(1);
  });

  it("counts every message from others when I have never replied", () => {
    expect(unreadUntilReply(messages.filter((message) => message.user_id !== "me"), mine)).toBe(3);
  });

  it("applies the same rule to support tickets on both sides", () => {
    const ticket = {
      messages: [
        { sender_role: "member", created_at: "2026-12-20T09:00:00.000Z" },
        { sender_role: "support", created_at: "2026-12-20T09:05:00.000Z" },
        { sender_role: "support", created_at: "2026-12-20T09:06:00.000Z" },
      ],
    };
    expect(supportTicketUnread(ticket, "member")).toBe(2);
    expect(supportTicketUnread(ticket, "staff")).toBe(0);

    const answered = {
      messages: [
        ...ticket.messages,
        { sender_role: "member", created_at: "2026-12-20T09:10:00.000Z" },
      ],
    };
    expect(supportTicketUnread(answered, "member")).toBe(0);
    expect(supportTicketUnread(answered, "staff")).toBe(1);
  });

  it("never counts a closed support ticket as unread", () => {
    const closed = {
      status: "resolved",
      messages: [
        { sender_role: "member", created_at: "2026-12-20T09:00:00.000Z" },
        { sender_role: "support", created_at: "2026-12-20T09:05:00.000Z" },
        { sender_role: "support", created_at: "2026-12-20T09:06:00.000Z" },
      ],
    };
    expect(supportTicketUnread(closed, "member")).toBe(0);
    expect(supportTicketUnread(closed, "staff")).toBe(0);
  });

  it("clears unread on an open ticket once it is opened, then counts new replies", () => {
    const ticket = {
      status: "open",
      messages: [
        { sender_role: "member", created_at: "2026-12-20T09:00:00.000Z" },
        { sender_role: "support", created_at: "2026-12-20T09:05:00.000Z" },
      ],
    };
    expect(supportTicketUnread(ticket, "member", "2026-12-20T09:05:00.000Z")).toBe(0);
    const withNewReply = {
      ...ticket,
      messages: [
        ...ticket.messages,
        { sender_role: "support", created_at: "2026-12-20T09:15:00.000Z" },
      ],
    };
    expect(supportTicketUnread(withNewReply, "member", "2026-12-20T09:05:00.000Z")).toBe(1);
  });
});
