import { beforeEach, describe, expect, it } from "vitest";
import { loadChatReads, markChatRead, onChatReadsChange, unreadCount } from "@/components/member-platform/chat-reads";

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
