import { describe, expect, it } from "vitest";
import { reminderIsOutdated, reminderNotifiesAllMembers } from "@/lib/reminders";

describe("member reminder notifications", () => {
  it("sends public reminders to every approved member's inbox", () => {
    expect(reminderNotifiesAllMembers("public")).toBe(true);
  });

  it("keeps member-specific reminders private instead of notifying every member", () => {
    expect(reminderNotifiesAllMembers("member")).toBe(false);
  });

  it("does not notify every member for administrator-only reminders", () => {
    expect(reminderNotifiesAllMembers("admins")).toBe(false);
  });
});

describe("outdated reminders", () => {
  const today = new Date("2026-12-19T09:00:00");

  it("drops a one-time reminder whose date has passed", () => {
    expect(
      reminderIsOutdated({ reminder_date: "2026-12-18", recurrence: "none", recurrence_until: null }, today),
    ).toBe(true);
  });

  it("keeps a one-time reminder dated today", () => {
    expect(
      reminderIsOutdated({ reminder_date: "2026-12-19", recurrence: "none", recurrence_until: null }, today),
    ).toBe(false);
  });

  it("keeps recurring reminders even when the start date has passed", () => {
    expect(
      reminderIsOutdated({ reminder_date: "2020-03-04", recurrence: "yearly", recurrence_until: null }, today),
    ).toBe(false);
  });

  it("drops a recurring reminder once its repeat window has ended", () => {
    expect(
      reminderIsOutdated({ reminder_date: "2026-01-04", recurrence: "monthly", recurrence_until: "2026-11-04" }, today),
    ).toBe(true);
  });

  it("keeps a recurring reminder whose repeat window ends today", () => {
    expect(
      reminderIsOutdated({ reminder_date: "2026-01-04", recurrence: "monthly", recurrence_until: "2026-12-19" }, today),
    ).toBe(false);
  });
});
