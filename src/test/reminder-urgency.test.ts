import { expect, it } from "vitest";
import { reminderUrgency } from "@/components/member-platform/reminder-urgency";

const today = new Date("2026-12-19T00:00:00");
const inDays = (days: number) => {
  const date = new Date(today);
  date.setDate(date.getDate() + days);
  return date;
};

it("warns a yearly reminder a month ahead and turns red in the last week", () => {
  expect(reminderUrgency(inDays(31), "yearly", today).tone).toBe("green");
  expect(reminderUrgency(inDays(30), "yearly", today).tone).toBe("yellow");
  expect(reminderUrgency(inDays(8), "yearly", today).tone).toBe("yellow");
  expect(reminderUrgency(inDays(7), "yearly", today).tone).toBe("red");
});

it("warns a monthly reminder a week ahead and turns red on the last day", () => {
  expect(reminderUrgency(inDays(8), "monthly", today).tone).toBe("green");
  expect(reminderUrgency(inDays(7), "monthly", today).tone).toBe("yellow");
  expect(reminderUrgency(inDays(2), "monthly", today).tone).toBe("yellow");
  expect(reminderUrgency(inDays(1), "monthly", today).tone).toBe("red");
});

it("warns a weekly reminder three days ahead and turns red on the last day", () => {
  expect(reminderUrgency(inDays(4), "weekly", today).tone).toBe("green");
  expect(reminderUrgency(inDays(3), "weekly", today).tone).toBe("yellow");
  expect(reminderUrgency(inDays(2), "weekly", today).tone).toBe("yellow");
  expect(reminderUrgency(inDays(1), "weekly", today).tone).toBe("red");
});

it("marks today and past reminders red", () => {
  expect(reminderUrgency(inDays(0), "yearly", today)).toEqual({ label: "Today", tone: "red" });
  expect(reminderUrgency(inDays(-2), "monthly", today)).toEqual({ label: "Past", tone: "red" });
});
