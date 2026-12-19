export type ReminderRecurrence = "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";

export type ReminderUrgency = { label: string; tone: "red" | "yellow" | "green" };

// How far ahead each recurrence starts warning: yellow = first warning, red = final warning.
const warningWindows: Record<ReminderRecurrence, { yellow: number; red: number }> = {
  yearly: { yellow: 30, red: 7 },
  monthly: { yellow: 7, red: 1 },
  weekly: { yellow: 3, red: 1 },
  daily: { yellow: 7, red: 1 },
  none: { yellow: 7, red: 1 },
  custom: { yellow: 7, red: 1 },
};

export function reminderUrgency(
  date: Date,
  recurrence: ReminderRecurrence,
  today: Date = new Date(),
): ReminderUrgency {
  const days = Math.ceil(
    (new Date(date.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 86400000,
  );
  if (days < 0) return { label: "Past", tone: "red" };
  if (days === 0) return { label: "Today", tone: "red" };
  const window = warningWindows[recurrence];
  const label = days === 1 ? "1 day left" : `${days} days left`;
  if (days <= window.red) return { label, tone: "red" };
  if (days <= window.yellow) return { label, tone: "yellow" };
  return { label, tone: "green" };
}
