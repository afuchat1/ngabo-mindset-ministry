export type ReminderVisibility = "public" | "member";

export function reminderNotifiesAllMembers(visibility: ReminderVisibility) {
  return visibility === "public";
}
