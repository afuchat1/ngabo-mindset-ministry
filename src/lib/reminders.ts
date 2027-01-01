export type ReminderVisibility = "public" | "member" | "admins";

export function reminderNotifiesAllMembers(visibility: ReminderVisibility) {
  return visibility === "public";
}

export type ReminderSchedule = {
  reminder_date: string;
  recurrence: string;
  recurrence_until: string | null;
};

// A reminder is outdated once it can no longer come round again:
// a one-time reminder whose date has passed, or a recurring one whose repeat window has ended.
export function reminderIsOutdated(reminder: ReminderSchedule, today: Date = new Date()) {
  const startOfToday = new Date(today.toDateString());
  if (reminder.recurrence_until) {
    const until = new Date(`${reminder.recurrence_until}T12:00:00`);
    if (until < startOfToday) return true;
  }
  if (reminder.recurrence !== "none") return false;
  return new Date(`${reminder.reminder_date}T12:00:00`) < startOfToday;
}
