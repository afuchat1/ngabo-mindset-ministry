import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Pause, Play, Trash2, CalendarClock, BellRing } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { SupportFab } from "@/components/member-platform/support-fab";
import { useAdminPlatformData } from "@/components/member-platform/use-platform";
import { useNavigate } from "@tanstack/react-router";
import "@/components/member-platform/workspace.css";

type Reminder = {
  id: string; title: string; description: string; category: "birthday" | "anniversary" | "event" | "other";
  visibility: "public" | "member"; member_user_id: string | null; reminder_date: string; reminder_time: string | null;
  timezone: string; recurrence: "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";
  recurrence_interval: number; recurrence_days: number[]; recurrence_until: string | null;
  notify_all_members: boolean; status: "active" | "paused" | "cancelled"; created_at: string;
};
type Member = { user_id: string; first_name: string; last_name: string; email: string; approval_status: string };
const weekDays = [{ value: 0, label: "Sun" }, { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" }, { value: 4, label: "Thu" }, { value: 5, label: "Fri" }, { value: 6, label: "Sat" }];

function nextReminderDate(reminder: Reminder, now = new Date()) {
  const base = new Date(`${reminder.reminder_date}T12:00:00`);
  if (reminder.recurrence === "none") return base;
  const candidate = new Date(base);
  if (reminder.recurrence === "yearly") {
    const yearDiff = Math.max(0, now.getFullYear() - base.getFullYear());
    const targetYear = base.getFullYear() + Math.ceil(yearDiff / reminder.recurrence_interval) * reminder.recurrence_interval;
    candidate.setFullYear(targetYear, base.getMonth(), 1);
    candidate.setDate(Math.min(base.getDate(), new Date(targetYear, base.getMonth() + 1, 0).getDate()));
    if (candidate < new Date(now.toDateString())) {
      const nextYear = candidate.getFullYear() + reminder.recurrence_interval;
      candidate.setFullYear(nextYear, base.getMonth(), 1);
      candidate.setDate(Math.min(base.getDate(), new Date(nextYear, base.getMonth() + 1, 0).getDate()));
    }
    return candidate;
  }
  if (reminder.recurrence === "monthly") {
    const monthDiff = Math.max(0, (now.getFullYear() - base.getFullYear()) * 12 + now.getMonth() - base.getMonth());
    const nextMonth = Math.ceil(monthDiff / reminder.recurrence_interval) * reminder.recurrence_interval;
    candidate.setFullYear(base.getFullYear(), base.getMonth() + nextMonth, 1);
    candidate.setDate(Math.min(base.getDate(), new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0).getDate()));
    if (candidate < new Date(now.toDateString())) candidate.setMonth(candidate.getMonth() + reminder.recurrence_interval);
    return candidate;
  }
  if (reminder.recurrence === "weekly" || reminder.recurrence === "daily" || reminder.recurrence === "custom") {
    const today = new Date(now.toDateString());
    while (candidate < today || (
      reminder.recurrence === "weekly" && (reminder.recurrence_days.length > 0 ? !reminder.recurrence_days.includes(candidate.getDay()) : candidate.getDay() !== base.getDay())
    ) || (
      reminder.recurrence === "custom" && !reminder.recurrence_days.includes(candidate.getDay())
    ) || (
      reminder.recurrence !== "daily" && Math.floor((candidate.getTime() - base.getTime()) / 604800000) % reminder.recurrence_interval !== 0
    )) {
      candidate.setDate(candidate.getDate() + (reminder.recurrence === "daily" ? reminder.recurrence_interval : 1));
    }
  }
  return candidate;
}
function warningLabel(date: Date) {
  const days = Math.ceil((new Date(date.toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  if (days < 0) return { label: "Past", tone: "text-muted-foreground" };
  if (days === 0) return { label: "Today", tone: "text-destructive motion-safe:animate-pulse" };
  if (days <= 7) return { label: `${days} day${days === 1 ? "" : "s"} left`, tone: "text-destructive motion-safe:animate-pulse" };
  if (days <= 30) return { label: `${days} days left`, tone: "text-amber-600" };
  return { label: `${days} days left`, tone: "text-emerald-600" };
}

export function AdminRemindersPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const supportData = useAdminPlatformData();
  const db = supabase as any;
  const reminders = useQuery({ queryKey: ["admin-member-reminders"], queryFn: async () => {
    const { data, error } = await db.from("member_reminders").select("*").order("reminder_date").order("created_at", { ascending: false });
    if (error) throw error; return (data ?? []) as Reminder[];
  }, refetchInterval: 30000 });
  const deliveries = useQuery({ queryKey: ["admin-reminder-deliveries"], queryFn: async () => { const { data, error } = await db.from("reminder_notification_deliveries").select("id,recipient_user_id,occurrence_date,warning_level,delivered_at,member_reminders(title)").order("delivered_at", { ascending: false }).limit(100); if (error) throw error; return data ?? []; }, refetchInterval: 60000 });
  const members = useQuery({ queryKey: ["admin-reminder-members"], queryFn: async () => {
    const { data, error } = await db.from("member_profiles").select("user_id,first_name,last_name,email,approval_status").order("first_name").order("last_name");
    if (error) throw error; return (data ?? []) as Member[];
  } });
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Reminder["category"]>("event");
  const [visibility, setVisibility] = useState<Reminder["visibility"]>("public");
  const [memberId, setMemberId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [recurrence, setRecurrence] = useState<Reminder["recurrence"]>("none");
  const [interval, setInterval] = useState("1");
  const [days, setDays] = useState<number[]>([]);
  const [until, setUntil] = useState("");
  const [notifyAll, setNotifyAll] = useState(false);
  const [status, setStatus] = useState<Reminder["status"]>("active");

  function reset(item: Reminder | null = null) {
    setEditing(item); setTitle(item?.title ?? ""); setDescription(item?.description ?? "");
    setCategory(item?.category ?? "event"); setVisibility(item?.visibility ?? "public");
    setMemberId(item?.member_user_id ?? ""); setDate(item?.reminder_date ?? "");
    setTime(item?.reminder_time?.slice(0, 5) ?? ""); setRecurrence(item?.recurrence ?? "none");
    setInterval(String(item?.recurrence_interval ?? 1)); setDays(item?.recurrence_days ?? []); setUntil(item?.recurrence_until ?? "");
    setNotifyAll(item?.notify_all_members ?? false); setStatus(item?.status ?? "active"); setOpen(true);
  }
  async function refresh() { await client.invalidateQueries({ queryKey: ["admin-member-reminders"] }); }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!date || (visibility === "member" && !memberId)) { toast.error("Choose a date and a member for a member-specific reminder."); return; }
    setBusy(true);
    const payload = {
      title: title.trim(), description: description.trim(), category, visibility,
      member_user_id: visibility === "member" ? memberId : null,
      reminder_date: date, reminder_time: time || null, timezone: "Africa/Kampala",
      recurrence, recurrence_interval: Math.max(1, Math.min(365, Number(interval) || 1)), recurrence_days: days,
      recurrence_until: until || null, notify_all_members: visibility === "public" && notifyAll,
      status,
    };
    try {
      const result = editing
        ? await db.from("member_reminders").update(payload).eq("id", editing.id).select("id").single()
        : await db.from("member_reminders").insert({ ...payload, created_by: (await supabase.auth.getUser()).data.user?.id }).select("id").single();
      if (result.error) throw result.error;
      await refresh(); setOpen(false); toast.success(editing ? "Reminder updated" : "Reminder created");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save reminder"); }
    finally { setBusy(false); }
  }
  async function updateStatus(item: Reminder, next: Reminder["status"]) {
    const { error } = await db.from("member_reminders").update({ status: next }).eq("id", item.id);
    if (error) toast.error("Could not update reminder"); else { await refresh(); await client.invalidateQueries({ queryKey: ["admin-reminder-deliveries"] }); toast.success(next === "paused" ? "Reminder paused" : "Reminder resumed"); }
  }
  async function remove(item: Reminder) {
    if (!window.confirm(`Delete “${item.title}”? This also removes its reminder delivery history.`)) return;
    const { error } = await db.from("member_reminders").delete().eq("id", item.id);
    if (error) toast.error("Could not delete reminder"); else { await refresh(); await client.invalidateQueries({ queryKey: ["admin-reminder-deliveries"] }); toast.success("Reminder deleted"); }
  }
  const rows = reminders.data ?? [];
  const filtered = useMemo(() => rows.filter(item => {
    const member = members.data?.find(m => m.user_id === item.member_user_id);
    const warning = warningLabel(nextReminderDate(item));
    const haystack = [item.title, item.description, item.category, item.visibility, item.status, warning.label, member?.first_name, member?.last_name, member?.email].join(" ").toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  }), [rows, members.data, query]);
  return <main className="min-h-screen bg-background"><section className="mx-auto max-w-5xl px-6 py-10">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase text-primary">MINISTRIES & NETWORK</p><h1 className="mt-2 text-3xl font-extrabold">Member reminders</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Birthdays, anniversaries and important dates. Public reminders are visible to everyone; member-specific reminders are private to the selected member and administrators.</p></div><Button onClick={() => reset()}><Plus />Create reminder</Button></div>
    <div className="mt-8 grid gap-4 sm:grid-cols-3"><div className="border-b py-3"><strong className="block text-2xl">{rows.filter(r => r.status === "active").length}</strong><span className="text-sm text-muted-foreground">Active reminders</span></div><div className="border-b py-3"><strong className="block text-2xl">{rows.filter(r => r.visibility === "public").length}</strong><span className="text-sm text-muted-foreground">Public reminders</span></div><div className="border-b py-3"><strong className="block text-2xl">{rows.filter(r => r.visibility === "member").length}</strong><span className="text-sm text-muted-foreground">Member-specific</span></div></div>
    <div className="relative mt-7"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search title, member, category or status" className="pl-9"/></div>
    {reminders.isPending ? <p className="py-12 text-muted-foreground">Loading reminders…</p> : reminders.isError ? <div role="alert" className="py-12"><p>Could not load reminders.</p><Button className="mt-3" variant="outline" onClick={() => void reminders.refetch()}>Try again</Button></div> : filtered.length === 0 ? <p className="py-12 text-muted-foreground">{query ? "No reminders match your search." : "No reminders have been created yet."}</p> : <div className="mt-3 divide-y">{filtered.map(item => {
      const member = members.data?.find(m => m.user_id === item.member_user_id);
      const urgency = warningLabel(nextReminderDate(item));
      return <article key={item.id} className="flex flex-wrap items-start gap-4 py-5"><div className="mt-1 rounded-full bg-primary/10 p-2 text-primary"><CalendarClock className="size-5"/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold">{item.title}</h2><span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{item.category}</span><span className="rounded-full bg-muted px-2 py-0.5 text-xs">{item.visibility === "public" ? "Public" : "Specific member"}</span></div><p className="mt-1 text-sm text-muted-foreground">{item.description || "No description"}</p><p className="mt-2 text-xs text-muted-foreground">{member ? `${member.first_name} ${member.last_name} · ${member.email}` : item.visibility === "public" ? "Visible to everyone" : "Member not available"} · {item.recurrence === "none" ? "One-time" : `Repeats ${item.recurrence}`}</p><p className={`mt-1 text-xs font-semibold ${urgency.tone}`}>{urgency.label} · {nextReminderDate(item).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kampala" })} · {item.status}</p>{item.notify_all_members && <p className="mt-1 flex items-center gap-1 text-xs text-primary"><BellRing className="size-3"/>Member notifications enabled</p>}</div><div className="flex shrink-0 gap-1"><Button size="icon" variant="ghost" aria-label={`Edit ${item.title}`} onClick={() => reset(item)}><Pencil className="size-4"/></Button>{item.status === "active" ? <Button size="icon" variant="ghost" aria-label={`Pause ${item.title}`} onClick={() => void updateStatus(item, "paused")}><Pause className="size-4"/></Button> : item.status === "paused" ? <Button size="icon" variant="ghost" aria-label={`Resume ${item.title}`} onClick={() => void updateStatus(item, "active")}><Play className="size-4"/></Button> : null}<Button size="icon" variant="ghost" aria-label={`Delete ${item.title}`} onClick={() => void remove(item)}><Trash2 className="size-4 text-destructive"/></Button></div></article>;
    })}</div>}
  </section>
  <section className="mx-auto max-w-5xl px-6 pb-12"><div className="border-t pt-7"><h2 className="text-xl font-bold">Notification history</h2><p className="mt-1 text-sm text-muted-foreground">Recent in-app reminder deliveries to members and administrators.</p>{deliveries.isPending ? <p className="py-5 text-sm text-muted-foreground">Loading delivery history…</p> : deliveries.isError ? <p className="py-5 text-sm text-destructive">Could not load delivery history.</p> : deliveries.data?.length ? <div className="mt-4 divide-y">{deliveries.data.map((item: any) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><strong>{item.member_reminders?.title ?? "Reminder"}</strong><p className="text-xs text-muted-foreground">{item.recipient_user_id} · {item.occurrence_date}</p></div><div className="text-right"><span className="capitalize">{item.warning_level.replace("_", " ")}</span><p className="text-xs text-muted-foreground">{new Date(item.delivered_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" })}</p></div></div>)}</div> : <p className="py-5 text-sm text-muted-foreground">No reminder notifications have been delivered yet.</p>}</div></section>
  <SupportFab unreadCount={supportData.data?.counts.openTickets ?? 0} onClick={() => void navigate({ to: "/admin/$section", params: { section: "support" } })}/>
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{editing ? "Edit reminder" : "Create reminder"}</DialogTitle></DialogHeader><form onSubmit={save} className="space-y-4">
    <div className="space-y-2"><Label htmlFor="reminder-title">Title</Label><Input id="reminder-title" required maxLength={160} value={title} onChange={e => setTitle(e.target.value)} placeholder="John Doe's birthday"/></div>
    <div className="space-y-2"><Label htmlFor="reminder-description">Description</Label><Textarea id="reminder-description" value={description} onChange={e => setDescription(e.target.value)} rows={3}/></div>
    <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>Category</Label><Select value={category} onValueChange={v => setCategory(v as Reminder["category"])}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="birthday">Birthday</SelectItem><SelectItem value="anniversary">Anniversary</SelectItem><SelectItem value="event">Event</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>Visibility</Label><Select value={visibility} onValueChange={v => setVisibility(v as Reminder["visibility"])}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="public">Public · everyone</SelectItem><SelectItem value="member">Specific member</SelectItem></SelectContent></Select></div></div>
    {visibility === "member" && <div className="space-y-2"><Label>Registered member</Label><Select value={memberId} onValueChange={setMemberId}><SelectTrigger><SelectValue placeholder="Select a member"/></SelectTrigger><SelectContent>{(members.data ?? []).map(m => <SelectItem key={m.user_id} value={m.user_id}>{m.first_name} {m.last_name} · {m.email}</SelectItem>)}</SelectContent></Select>{members.isError && <p className="text-xs text-destructive">Could not load member list.</p>}</div>}
    <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="reminder-date">Date</Label><Input id="reminder-date" type="date" required value={date} onChange={e => setDate(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="reminder-time">Time (Kampala)</Label><Input id="reminder-time" type="time" value={time} onChange={e => setTime(e.target.value)}/></div></div>
    <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>Recurrence</Label><Select value={recurrence} onValueChange={v => setRecurrence(v as Reminder["recurrence"])}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">One-time</SelectItem><SelectItem value="yearly">Every year</SelectItem><SelectItem value="monthly">Every month</SelectItem><SelectItem value="weekly">Every week</SelectItem><SelectItem value="daily">Every day</SelectItem><SelectItem value="custom">Custom interval</SelectItem></SelectContent></Select></div>{recurrence !== "none" && <div className="space-y-2"><Label>Repeat interval (for custom/daily/weekly/monthly)</Label><Input type="number" min="1" max="365" value={interval} onChange={e => setInterval(e.target.value)}/></div>}</div>
    {(recurrence === "weekly" || recurrence === "custom") && <div className="space-y-2"><Label>Repeat on weekdays</Label><div className="flex flex-wrap gap-2">{weekDays.map(day => <Button key={day.value} type="button" size="sm" variant={days.includes(day.value) ? "default" : "outline"} aria-pressed={days.includes(day.value)} onClick={() => setDays(current => current.includes(day.value) ? current.filter(value => value !== day.value) : [...current, day.value].sort())}>{day.label}</Button>)}</div><p className="text-xs text-muted-foreground">For weekly recurrence, leave empty to use the starting weekday. Custom recurrence requires at least one weekday.</p></div>}{recurrence !== "none" && <div className="space-y-2"><Label htmlFor="reminder-until">Repeat until (optional)</Label><Input id="reminder-until" type="date" min={date || undefined} value={until} onChange={e => setUntil(e.target.value)}/></div>}
    {visibility === "public" && <label className="flex items-start gap-3 rounded-md border p-3 text-sm"><Checkbox checked={notifyAll} onCheckedChange={v => setNotifyAll(v === true)}/><span><strong>Notify all registered members</strong><span className="mt-1 block text-muted-foreground">Off by default. When enabled, reminder notifications may be sent to the membership.</span></span></label>}
    <div className="space-y-2"><Label>Status</Label><Select value={status} onValueChange={v => setStatus(v as Reminder["status"])}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="paused">Paused</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select></div>
    <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={busy || (visibility === "member" && !memberId) || (recurrence === "custom" && days.length === 0)}>{busy ? "Saving…" : editing ? "Save changes" : "Create reminder"}</Button></div>
  </form></DialogContent></Dialog>
  </main>;
}
