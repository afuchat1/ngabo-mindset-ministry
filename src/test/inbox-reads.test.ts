import { beforeEach, describe, expect, it } from "vitest";
import {
  latestMemberMessageId,
  loadAdminInboxReads,
  markAdminInboxRead,
  onAdminInboxReadsChange,
} from "@/components/member-platform/inbox-reads";

describe("administrator inbox read state", () => {
  beforeEach(() => window.localStorage.clear());

  it("clears a conversation as soon as its latest message is read", () => {
    expect(loadAdminInboxReads()).toEqual({});
    const reads = markAdminInboxRead("ticket-1", "message-1");
    expect(reads["ticket-1"]).toBe("message-1");
    expect(loadAdminInboxReads()["ticket-1"]).toBe("message-1");
  });

  it("shows the conversation again when the member writes a newer message", () => {
    markAdminInboxRead("ticket-1", "message-1");
    expect(loadAdminInboxReads()["ticket-1"]).not.toBe("message-2");
  });

  it("tells the inbox to refresh its badge immediately", () => {
    let notifications = 0;
    const stop = onAdminInboxReadsChange(() => { notifications += 1; });
    markAdminInboxRead("ticket-2", "message-9");
    stop();
    markAdminInboxRead("ticket-3", "message-10");
    expect(notifications).toBe(1);
  });

  it("finds the latest member message in a conversation", () => {
    expect(latestMemberMessageId([
      { id: "a", sender_role: "member" },
      { id: "b", sender_role: "support" },
    ])).toBe("a");
    expect(latestMemberMessageId([{ id: "b", sender_role: "support" }])).toBeUndefined();
  });
});
