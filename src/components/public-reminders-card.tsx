import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarHeart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type PublicReminder = {
  id: string; title: string; description: string; category: string; reminder_date: string;
  reminder_time: string | null; recurrence: string; recurrence_interval: number; recurrence_days: number[]; recurrence_until: string | null;
};
function nextDate(item: PublicReminder, now = new Date()) {
  const base = new Date(`${item.reminder_date}T12:00:00`);
  if (item.recurrence === "none") return base;
  if (item.recurrence === "yearly") {
    const date = new Date(base);
    const yearDiff = Math.max(0, now.getFullYear() - base.getFullYear());
    const targetYear = base.getFullYear() + Math.ceil(yearDiff / item.recurrence_interval) * item.recurrence_interval;
    date.setFullYear(targetYear, base.getMonth(), 1);
    date.setDate(Math.min(base.getDate(), new Date(targetYear, base.getMonth() + 1, 0).getDate()));
    if (date < new Date(now.toDateString())) {
      const nextYear = date.getFullYear() + item.recurrence_interval;
      date.setFullYear(nextYear, base.getMonth(), 1);
      date.setDate(Math.min(base.getDate(), new Date(nextYear, base.getMonth() + 1, 0).getDate()));
    }
    return date;
  }
  if (item.recurrence === "monthly") {
    const monthDiff = Math.max(0, (now.getFullYear() - base.getFullYear()) * 12 + now.getMonth() - base.getMonth());
    const date = new Date(base.getFullYear(), base.getMonth() + Math.ceil(monthDiff / item.recurrence_interval) * item.recurrence_interval, 1, 12);
    date.setDate(Math.min(base.getDate(), new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
    if (date < new Date(now.toDateString())) date.setMonth(date.getMonth() + item.recurrence_interval);
    return date;
  }
  const date = new Date(base);
  while (date < new Date(now.toDateString()) || (
    item.recurrence === "weekly" && (item.recurrence_days.length > 0 ? !item.recurrence_days.includes(date.getDay()) : date.getDay() !== base.getDay())
  ) || (
    item.recurrence === "custom" && !item.recurrence_days.includes(date.getDay())
  ) || (
    item.recurrence !== "daily" &&
    Math.floor((date.getTime() - base.getTime()) / 604800000) % item.recurrence_interval !== 0
  )) date.setDate(date.getDate() + (item.recurrence === "daily" ? item.recurrence_interval : 1));
  return date;
}
export function PublicRemindersCard() {
  const query = useQuery({
    queryKey: ["public-member-reminders"],
    queryFn: async () => {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kampala" }).format(new Date());
      const { data, error } = await (supabase as any).from("public_member_reminders")
        .select("id,title,description,category,reminder_date,reminder_time,recurrence,recurrence_interval,recurrence_days,recurrence_until")
        .or(`recurrence.neq.none,reminder_date.gte.${today}`)
        .order("reminder_date").limit(100);
      if (error) throw error;
      return (data ?? []) as PublicReminder[];
    },
    refetchInterval: 60000,
  });
  const upcoming = useMemo(() => (query.data ?? [])
    .map(item => ({ ...item, next: nextDate(item) }))
    .filter(item => !item.recurrence_until || item.next.toISOString().slice(0, 10) <= item.recurrence_until)
    .filter(item => item.next.getTime() >= new Date(new Date().toDateString()).getTime())
    .sort((a, b) => a.next.getTime() - b.next.getTime()).slice(0, 4), [query.data]);
  if (query.isError || !query.data?.length || !upcoming.length) return null;
  return <aside aria-label="Community reminders" className="mt-4 w-full max-w-2xl overflow-hidden rounded-lg border border-primary/25 bg-card text-left">
    <h2 className="flex items-center gap-2 border-b bg-muted px-5 py-3 text-base font-extrabold text-primary"><CalendarHeart className="size-5"/>Community reminders</h2>
    <div className="divide-y">{upcoming.map(item => <div key={item.id} className="flex items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1"><p className="font-bold">{item.title}</p>{item.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}<p className="mt-1 text-xs capitalize text-muted-foreground">{item.category}{item.recurrence !== "none" ? ` · ${item.recurrence}` : ""}</p></div>
      <time className="shrink-0 text-right text-sm font-semibold text-primary" dateTime={item.next.toISOString()}>{item.next.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Kampala" })}</time>
    </div>)}</div>
  </aside>;
}
