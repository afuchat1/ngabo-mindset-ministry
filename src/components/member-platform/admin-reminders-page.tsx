import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getTeamMembers, type DirectoryMember } from "@/lib/member-management.functions";
import { Plus, Search, CalendarClock, BellRing, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { reminderIsOutdated, reminderNotifiesAllMembers } from "@/lib/reminders";
import { SupportFab } from "@/components/member-platform/support-fab";
import { ReminderCard } from "@/components/member-platform/reminder-card";
import { ReminderMemberPicker } from "@/components/member-platform/reminder-member-picker";
import { reminderUrgency } from "@/components/member-platform/reminder-urgency";
import {
  adminMemberRemindersQuery,
  adminReminderDeliveriesQuery,
  type Reminder,
} from "@/components/member-platform/dashboard-queries";
import { useAdminPlatformData } from "@/components/member-platform/use-platform";
import { useNavigate } from "@tanstack/react-router";
import "@/components/member-platform/workspace.css";
import "@/components/member-platform/reminders.css";

type Member = {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  approval_status: string;
};
const weekDays = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

const categories = [
  { value: "birthday", label: "Birthday" },
  { value: "anniversary", label: "Anniversary" },
  { value: "event", label: "Event" },
  { value: "other", label: "Other" },
] as const;

const recurrences = [
  { value: "none", label: "One-time" },
  { value: "yearly", label: "Every year" },
  { value: "monthly", label: "Every month" },
  { value: "weekly", label: "Every week" },
  { value: "daily", label: "Every day" },
  { value: "custom", label: "Custom interval" },
] as const;

const statuses = [
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const filters = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
] as const;

type Filter = (typeof filters)[number]["value"];

function nextReminderDate(reminder: Reminder, now = new Date()) {
  const base = new Date(`${reminder.reminder_date}T12:00:00`);
  if (reminder.recurrence === "none") return base;
  const candidate = new Date(base);
  if (reminder.recurrence === "yearly") {
    const yearDiff = Math.max(0, now.getFullYear() - base.getFullYear());
    const targetYear =
      base.getFullYear() +
      Math.ceil(yearDiff / reminder.recurrence_interval) * reminder.recurrence_interval;
    candidate.setFullYear(targetYear, base.getMonth(), 1);
    candidate.setDate(
      Math.min(base.getDate(), new Date(targetYear, base.getMonth() + 1, 0).getDate()),
    );
    if (candidate < new Date(now.toDateString())) {
      const nextYear = candidate.getFullYear() + reminder.recurrence_interval;
      candidate.setFullYear(nextYear, base.getMonth(), 1);
      candidate.setDate(
        Math.min(base.getDate(), new Date(nextYear, base.getMonth() + 1, 0).getDate()),
      );
    }
    return candidate;
  }
  if (reminder.recurrence === "monthly") {
    const monthDiff = Math.max(
      0,
      (now.getFullYear() - base.getFullYear()) * 12 + now.getMonth() - base.getMonth(),
    );
    const nextMonth =
      Math.ceil(monthDiff / reminder.recurrence_interval) * reminder.recurrence_interval;
    candidate.setFullYear(base.getFullYear(), base.getMonth() + nextMonth, 1);
    candidate.setDate(
      Math.min(
        base.getDate(),
        new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0).getDate(),
      ),
    );
    if (candidate < new Date(now.toDateString()))
      candidate.setMonth(candidate.getMonth() + reminder.recurrence_interval);
    return candidate;
  }
  if (
    reminder.recurrence === "weekly" ||
    reminder.recurrence === "daily" ||
    reminder.recurrence === "custom"
  ) {
    const today = new Date(now.toDateString());
    while (
      candidate < today ||
      (reminder.recurrence === "weekly" &&
        (reminder.recurrence_days.length > 0
          ? !reminder.recurrence_days.includes(candidate.getDay())
          : candidate.getDay() !== base.getDay())) ||
      (reminder.recurrence === "custom" &&
        !reminder.recurrence_days.includes(candidate.getDay())) ||
      (reminder.recurrence !== "daily" &&
        Math.floor((candidate.getTime() - base.getTime()) / 604800000) %
          reminder.recurrence_interval !==
          0)
    ) {
      candidate.setDate(
        candidate.getDate() + (reminder.recurrence === "daily" ? reminder.recurrence_interval : 1),
      );
    }
  }
  return candidate;
}

export function AdminRemindersPage({ limited = false }: { limited?: boolean }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const supportData = useAdminPlatformData(!limited);
  const loadTeamMembers = useServerFn(getTeamMembers);
  const db = supabase as any;
  const reminders = useQuery(adminMemberRemindersQuery);
  const deliveries = useQuery(adminReminderDeliveriesQuery);
  // The team directory is readable by every team role, so administrators and
  // staff share one member list without exposing other profile fields.
  const members = useQuery({
    queryKey: ["admin-reminder-members"],
    queryFn: async () => {
      const rows = (await loadTeamMembers()) as DirectoryMember[];
      return [...rows].sort((left, right) =>
        `${left.first_name} ${left.last_name}`.localeCompare(
          `${right.first_name} ${right.last_name}`,
        ),
      ) as Member[];
    },
  });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Reminder["category"]>("event");
  const [visibility, setVisibility] = useState<Reminder["visibility"]>("public");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [recurrence, setRecurrence] = useState<Reminder["recurrence"]>("none");
  const [interval, setInterval] = useState("1");
  const [days, setDays] = useState<number[]>([]);
  const [until, setUntil] = useState("");
  const [status, setStatus] = useState<Reminder["status"]>("active");

  function reset(item: Reminder | null = null) {
    setEditing(item);
    setTitle(item?.title ?? "");
    setDescription(item?.description ?? "");
    setCategory(item?.category ?? "event");
    setVisibility(item?.visibility ?? "public");
    setMemberIds(item?.member_user_id ? [item.member_user_id] : []);
    setDate(item?.reminder_date ?? "");
    setTime(item?.reminder_time?.slice(0, 5) ?? "");
    setRecurrence(item?.recurrence ?? "none");
    setInterval(String(item?.recurrence_interval ?? 1));
    setDays(item?.recurrence_days ?? []);
    setUntil(item?.recurrence_until ?? "");
    setStatus(item?.status ?? "active");
    setOpen(true);
  }
  async function refresh() {
    await client.invalidateQueries({ queryKey: ["admin-member-reminders"] });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!date || (visibility === "member" && memberIds.length === 0)) {
      toast.error("Choose a date and at least one member for a member-specific reminder.");
      return;
    }
    setBusy(true);
    const base = {
      title: title.trim(),
      description: description.trim(),
      category,
      visibility,
      reminder_date: date,
      reminder_time: time || null,
      timezone: "Africa/Kampala",
      recurrence,
      recurrence_interval: Math.max(1, Math.min(365, Number(interval) || 1)),
      recurrence_days: days,
      recurrence_until: until || null,
      notify_all_members: reminderNotifiesAllMembers(visibility),
      status,
    };
    // One row per recipient keeps every existing per-member reminder query and
    // delivery rule working unchanged.
    const recipients: (string | null)[] = visibility === "member" ? memberIds : [null];
    try {
      if (editing) {
        // Keep the existing reminder for the first recipient and add the rest.
        const [first, ...rest] = recipients;
        const result = await db
          .from("member_reminders")
          .update({ ...base, member_user_id: first })
          .eq("id", editing.id)
          .select("id")
          .single();
        if (result.error) throw result.error;
        const createdBy = (await supabase.auth.getUser()).data.user?.id;
        for (const memberUserId of rest) {
          const extra = await db
            .from("member_reminders")
            .insert({ ...base, member_user_id: memberUserId, created_by: createdBy })
            .select("id")
            .single();
          if (extra.error) throw extra.error;
        }
      } else {
        const createdBy = (await supabase.auth.getUser()).data.user?.id;
        for (const memberUserId of recipients) {
          const result = await db
            .from("member_reminders")
            .insert({ ...base, member_user_id: memberUserId, created_by: createdBy })
            .select("id")
            .single();
          if (result.error) throw result.error;
        }
      }
      await refresh();
      setOpen(false);
      toast.success(editing ? "Reminder updated" : "Reminder created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save reminder");
    } finally {
      setBusy(false);
    }
  }
  async function updateStatus(item: Reminder, next: Reminder["status"]) {
    const { error } = await db.from("member_reminders").update({ status: next }).eq("id", item.id);
    if (error) toast.error("Could not update reminder");
    else {
      await refresh();
      await client.invalidateQueries({ queryKey: ["admin-reminder-deliveries"] });
      toast.success(next === "paused" ? "Reminder paused" : "Reminder resumed");
    }
  }
  async function remove(item: Reminder) {
    if (
      !window.confirm(`Delete “${item.title}”? This also removes its reminder delivery history.`)
    )
      return;
    const { error } = await db.from("member_reminders").delete().eq("id", item.id);
    if (error) toast.error("Could not delete reminder");
    else {
      await refresh();
      await client.invalidateQueries({ queryKey: ["admin-reminder-deliveries"] });
      toast.success("Reminder deleted");
    }
  }
  const rows = useMemo(
    () => (reminders.data ?? []).filter((item) => !reminderIsOutdated(item)),
    [reminders.data],
  );
  const counts = useMemo(
    () => ({
      all: rows.length,
      active: rows.filter((item) => item.status === "active").length,
      paused: rows.filter((item) => item.status === "paused").length,
    }),
    [rows],
  );
  const upcomingCount = useMemo(() => {
    const today = new Date(new Date().toDateString());
    const limit = new Date(today);
    limit.setDate(limit.getDate() + 7);
    return rows.filter((item) => {
      if (item.status !== "active") return false;
      const next = nextReminderDate(item);
      return next >= today && next <= limit;
    }).length;
  }, [rows]);
  const filtered = useMemo(
    () =>
      rows.filter((item) => {
        if (filter === "active" && item.status !== "active") return false;
        if (filter === "paused" && item.status !== "paused") return false;
        const member = members.data?.find((m) => m.user_id === item.member_user_id);
        const warning = reminderUrgency(nextReminderDate(item), item.recurrence);
        const haystack = [
          item.title,
          item.description,
          item.category,
          item.visibility,
          item.status,
          warning.label,
          member?.first_name,
          member?.last_name,
          member?.email,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query.trim().toLowerCase());
      }),
    [rows, filter, members.data, query],
  );
  const memberOptions = members.data ?? [];
  const selectedMembers = memberOptions.filter((member) => memberIds.includes(member.user_id));

  return (
    <section className="ng-reminders">
      <header className="rem-hero">
        <div className="rem-hero-top">
          <div className="rem-hero-title">
            <span className="rem-hero-icon" aria-hidden="true">
              <CalendarClock />
            </span>
            <div>
              <h1>Reminders</h1>
              <p>
                {rows.length} {rows.length === 1 ? "reminder" : "reminders"} · {counts.active}{" "}
                active
              </p>
            </div>
          </div>
          <button type="button" className="rem-new" onClick={() => reset()}>
            <Plus />
            New reminder
          </button>
        </div>
        <div className="rem-stats">
          <div className="rem-stat">
            <span>Total</span>
            <strong>{rows.length}</strong>
          </div>
          <div className="rem-stat is-active">
            <span>Active</span>
            <strong>{counts.active}</strong>
          </div>
          <div className="rem-stat is-paused">
            <span>Paused</span>
            <strong>{counts.paused}</strong>
          </div>
          <div className="rem-stat is-soon">
            <span>Next 7 days</span>
            <strong>{upcomingCount}</strong>
          </div>
        </div>
      </header>

      <div className="rem-toolbar">
        <div className="rem-filters" role="tablist" aria-label="Filter reminders">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={filter === item.value}
              className={`rem-filter ${filter === item.value ? "is-active" : ""}`}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              <span>{counts[item.value]}</span>
            </button>
          ))}
        </div>
        <div className="rem-search">
          <Search />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search reminders"
            aria-label="Search reminders"
          />
        </div>
      </div>

      {reminders.isPending ? (
        <div className="rem-skeletons">
          {[0, 1, 2].map((key) => (
            <div key={key} className="rem-skeleton" />
          ))}
        </div>
      ) : reminders.isError ? (
        <div role="alert" className="rem-error">
          <p>Could not load reminders.</p>
          <Button variant="outline" onClick={() => void reminders.refetch()}>
            Try again
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rem-empty">
          <CalendarClock />
          <strong>{query || filter !== "all" ? "No matching reminders" : "No reminders yet"}</strong>
          <p>
            {query || filter !== "all"
              ? "Try another title, member, category or filter."
              : "Add birthdays, anniversaries and events so nobody misses a date."}
          </p>
          {!query && filter === "all" && (
            <button type="button" className="rem-new" onClick={() => reset()}>
              <Plus />
              New reminder
            </button>
          )}
        </div>
      ) : (
        <div className="rem-list">
          {filtered.map((item) => {
            const member = members.data?.find((m) => m.user_id === item.member_user_id);
            return (
              <ReminderCard
                key={item.id}
                reminder={item}
                nextDate={nextReminderDate(item)}
                urgency={reminderUrgency(nextReminderDate(item), item.recurrence)}
                memberName={
                  member
                    ? `${member.first_name} ${member.last_name}`
                    : item.visibility === "member"
                      ? "Member unavailable"
                      : null
                }
                onEdit={() => reset(item)}
                onToggle={() =>
                  void updateStatus(item, item.status === "active" ? "paused" : "active")
                }
                onDelete={() => void remove(item)}
                canDelete={!limited}
              />
            );
          })}
        </div>
      )}

      <details className="rem-history">
        <summary>
          Recent notifications{" "}
          <span>{deliveries.data?.length ? `${deliveries.data.length} sent` : "None yet"}</span>
        </summary>
        <div className="rem-history-list">
          {deliveries.isPending ? (
            <p className="rem-history-empty">Loading…</p>
          ) : deliveries.isError ? (
            <p className="rem-history-empty">Could not load delivery history.</p>
          ) : deliveries.data?.length ? (
            deliveries.data.map((item: any) => {
              const member = members.data?.find((m) => m.user_id === item.recipient_user_id);
              return (
                <div key={item.id} className="rem-history-row">
                  <div>
                    <strong>{item.member_reminders?.title ?? "Reminder"}</strong>
                    <small>
                      {member ? `${member.first_name} ${member.last_name}` : "Member"} ·{" "}
                      {item.occurrence_date}
                    </small>
                  </div>
                  <span>
                    {item.warning_level.replace("_", " ")}
                    <br />
                    {new Date(item.delivered_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      timeZone: "Africa/Kampala",
                    })}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="rem-history-empty">No reminder notifications sent yet.</p>
          )}
        </div>
      </details>

      {!limited && (
        <SupportFab
          unreadCount={supportData.data?.counts.openTickets ?? 0}
          onClick={() => void navigate({ to: "/admin/$section", params: { section: "support" } })}
        />
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rem-dialog max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit reminder" : "New reminder"}</DialogTitle>
            <DialogDescription>
              Reminders appear in members’ and administrators’ inboxes and notify them when the date arrives.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="rem-form">
            <fieldset className="rem-group">
              <legend>Details</legend>
              <div className="rem-field">
                <Label htmlFor="reminder-title">Title</Label>
                <Input
                  id="reminder-title"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="John Doe's birthday"
                />
              </div>
              <div className="rem-field">
                <Label htmlFor="reminder-description">Description (optional)</Label>
                <Textarea
                  id="reminder-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Add any details members should know"
                />
              </div>
              <div className="rem-field">
                <Label htmlFor="reminder-category">Category</Label>
                <select
                  id="reminder-category"
                  className="rem-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Reminder["category"])}
                >
                  {categories.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </fieldset>

            <fieldset className="rem-group">
              <legend>Who receives it</legend>
              <div className="rem-field">
                <Label htmlFor="reminder-visibility">Audience</Label>
                <select
                  id="reminder-visibility"
                  className="rem-select"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as Reminder["visibility"])}
                >
                  <option value="public">All approved members</option>
                  <option value="member">Specific members</option>
                  <option value="admins">Administrators only</option>
                </select>
              </div>
              {visibility === "member" && (
                <div className="rem-field">
                  <Label htmlFor="reminder-member">Member</Label>
                  {members.isPending ? (
                    <select id="reminder-member" className="rem-select" disabled>
                      <option>Loading members…</option>
                    </select>
                  ) : members.isError ? (
                    <div className="rem-inline-error" role="alert">
                      <span>Could not load the member list.</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void members.refetch()}
                      >
                        <RefreshCw className="size-3.5" />
                        Try again
                      </Button>
                    </div>
                  ) : memberOptions.length === 0 ? (
                    <select id="reminder-member" className="rem-select" disabled>
                      <option>No members available</option>
                    </select>
                  ) : (
                    <ReminderMemberPicker
                      id="reminder-member"
                      members={memberOptions}
                      selectedIds={memberIds}
                      onChange={setMemberIds}
                    />
                  )}
                  {selectedMembers.length > 0 && (
                    <p className="rem-hint">
                      {selectedMembers.length === 1 && selectedMembers[0]
                        ? `Only ${selectedMembers[0].first_name} ${selectedMembers[0].last_name} will receive this reminder, along with administrators.`
                        : `${selectedMembers.length} members will each receive this reminder, along with administrators.`}
                    </p>
                  )}
                </div>
              )}
              {visibility === "public" && (
                <p className="rem-note">
                  <BellRing />
                  Every approved member receives this reminder in their inbox, along with
                  administrators.
                </p>
              )}
              {visibility === "admins" && (
                <p className="rem-note is-admin">
                  <ShieldCheck />
                  Only administrators receive this reminder in their inbox. Members are not
                  notified.
                </p>
              )}
            </fieldset>

            <fieldset className="rem-group">
              <legend>When</legend>
              <div className="rem-grid-2">
                <div className="rem-field">
                  <Label htmlFor="reminder-date">Date</Label>
                  <Input
                    id="reminder-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div className="rem-field">
                  <Label htmlFor="reminder-time">Time (Kampala, optional)</Label>
                  <Input
                    id="reminder-time"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              </div>
              <div className="rem-grid-2">
                <div className="rem-field">
                  <Label htmlFor="reminder-recurrence">Repeat</Label>
                  <select
                    id="reminder-recurrence"
                    className="rem-select"
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as Reminder["recurrence"])}
                  >
                    {recurrences.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                {recurrence !== "none" && (
                  <div className="rem-field">
                    <Label htmlFor="reminder-interval">Repeat every</Label>
                    <Input
                      id="reminder-interval"
                      type="number"
                      min="1"
                      max="365"
                      value={interval}
                      onChange={(e) => setInterval(e.target.value)}
                    />
                  </div>
                )}
              </div>
              {(recurrence === "weekly" || recurrence === "custom") && (
                <div className="rem-field">
                  <Label>Repeat on</Label>
                  <div className="rem-days">
                    {weekDays.map((day) => (
                      <button
                        key={day.value}
                        type="button"
                        className={`rem-day ${days.includes(day.value) ? "is-on" : ""}`}
                        aria-pressed={days.includes(day.value)}
                        onClick={() =>
                          setDays((current) =>
                            current.includes(day.value)
                              ? current.filter((value) => value !== day.value)
                              : [...current, day.value].sort(),
                          )
                        }
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>
                  <p className="rem-hint">
                    For weekly reminders, leave empty to use the starting weekday. Custom repeat
                    needs at least one day.
                  </p>
                </div>
              )}
              {recurrence !== "none" && (
                <div className="rem-field">
                  <Label htmlFor="reminder-until">Repeat until (optional)</Label>
                  <Input
                    id="reminder-until"
                    type="date"
                    min={date || undefined}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                </div>
              )}
            </fieldset>

            <fieldset className="rem-group">
              <legend>Status</legend>
              <div className="rem-field">
                <Label htmlFor="reminder-status">Reminder status</Label>
                <select
                  id="reminder-status"
                  className="rem-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Reminder["status"])}
                >
                  {statuses.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </fieldset>

            <div className="rem-form-actions">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={
                  busy ||
                  (visibility === "member" && (memberIds.length === 0 || members.isError)) ||
                  (recurrence === "custom" && days.length === 0)
                }
              >
                {busy ? "Saving…" : editing ? "Save changes" : "Create reminder"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
