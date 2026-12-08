import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, BellRing, CalendarClock, Clock3, Repeat2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, LoadingState, MemberWorkspace } from "./shared";

type ReminderDetailsRecord = {
  id: string;
  title: string;
  description: string;
  category: "birthday" | "anniversary" | "event" | "other";
  reminder_date: string;
  reminder_time: string | null;
  recurrence: string;
  recurrence_interval: number;
  recurrence_days: number[];
  recurrence_until: string | null;
};

function formatReminderDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kampala",
  }).format(new Date(`${value}T12:00:00+03:00`));
}

function recurrenceLabel(reminder: ReminderDetailsRecord) {
  if (reminder.recurrence === "none") return "One-time reminder";
  const interval = reminder.recurrence_interval === 1 ? "" : ` every ${reminder.recurrence_interval} intervals`;
  return `Repeats ${reminder.recurrence}${interval}`;
}

export function ReminderDetails({ reminderId }: { reminderId: string }) {
  const query = useQuery({
    queryKey: ["member-reminder", reminderId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("member_reminders")
        .select("id,title,description,category,reminder_date,reminder_time,recurrence,recurrence_interval,recurrence_days,recurrence_until")
        .eq("id", reminderId)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as ReminderDetailsRecord | null;
    },
  });

  return (
    <MemberWorkspace
      active="/dashboard"
      title={query.data?.title ?? "Reminder"}
      kicker="INBOX NOTIFICATION"
      description="Your reminder details and schedule."
    >
      <Link to="/dashboard" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
        <ArrowLeft className="size-4" /> Back to overview
      </Link>
      {query.isPending ? (
        <LoadingState label="Loading reminder details" />
      ) : query.isError ? (
        <ErrorState
          title="We couldn’t load this reminder"
          message="Please try again. If the problem continues, contact the support team."
          onRetry={() => void query.refetch()}
        />
      ) : !query.data ? (
        <EmptyState
          icon={BellRing}
          title="This reminder is not available"
          detail="It may have been removed, or it may belong to another member."
          action={<Link to="/dashboard" className="mp-text-link">Return to your overview</Link>}
        />
      ) : (
        <article className="mp-panel mx-auto max-w-3xl">
          <div className="flex items-start gap-4">
            <div className="mp-journey-icon shrink-0"><CalendarClock size={22} /></div>
            <div className="min-w-0">
              <span className="mp-status mp-status-open capitalize">{query.data.category}</span>
              <h2 className="mt-3 text-2xl font-extrabold text-foreground">{query.data.title}</h2>
              {query.data.description && <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{query.data.description}</p>}
            </div>
          </div>
          <dl className="mt-7 grid gap-4 border-t pt-6 sm:grid-cols-2">
            <div className="flex gap-3">
              <CalendarClock className="mt-0.5 size-5 shrink-0 text-primary" />
              <div><dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Date</dt><dd className="mt-1 text-sm font-semibold text-foreground">{formatReminderDate(query.data.reminder_date)}</dd></div>
            </div>
            <div className="flex gap-3">
              <Clock3 className="mt-0.5 size-5 shrink-0 text-primary" />
              <div><dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Time</dt><dd className="mt-1 text-sm font-semibold text-foreground">{query.data.reminder_time ? `${query.data.reminder_time.slice(0, 5)} (Kampala)` : "No time specified"}</dd></div>
            </div>
            <div className="flex gap-3 sm:col-span-2">
              <Repeat2 className="mt-0.5 size-5 shrink-0 text-primary" />
              <div><dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Schedule</dt><dd className="mt-1 text-sm font-semibold text-foreground">{recurrenceLabel(query.data)}{query.data.recurrence_until ? ` · Until ${formatReminderDate(query.data.recurrence_until)}` : ""}</dd></div>
            </div>
          </dl>
        </article>
      )}
    </MemberWorkspace>
  );
}
