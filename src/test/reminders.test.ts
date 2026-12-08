import { describe, expect, it } from "vitest";
import { reminderNotifiesAllMembers } from "@/lib/reminders";

describe("member reminder notifications", () => {
  it("sends public reminders to every approved member's inbox", () => {
    expect(reminderNotifiesAllMembers("public")).toBe(true);
  });

  it("keeps member-specific reminders private instead of notifying every member", () => {
    expect(reminderNotifiesAllMembers("member")).toBe(false);
  });
});
