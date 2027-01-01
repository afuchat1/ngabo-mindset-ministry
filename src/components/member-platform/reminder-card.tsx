import {
  Cake,
  CalendarClock,
  Heart,
  PartyPopper,
  Pause,
  Pencil,
  Play,
  Repeat2,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
} from "lucide-react";

export type ReminderCardItem = {
  title: string;
  description: string;
  category: "birthday" | "anniversary" | "event" | "other";
  visibility: "public" | "member" | "admins";
  status: "active" | "paused" | "cancelled";
  reminder_time: string | null;
  recurrence: "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";
};

const categories = {
  birthday: { label: "Birthday", icon: Cake },
  anniversary: { label: "Anniversary", icon: Heart },
  event: { label: "Event", icon: PartyPopper },
  other: { label: "Other", icon: CalendarClock },
} as const;

const recurrences = {
  none: "One-time",
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
  custom: "Custom days",
} as const;

type Props = {
  reminder: ReminderCardItem;
  nextDate: Date;
  urgency: { label: string; tone: string };
  memberName?: string | null;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  canDelete?: boolean;
};

export function ReminderCard({
  reminder,
  nextDate,
  urgency,
  memberName,
  onEdit,
  onToggle,
  onDelete,
  canDelete = true,
}: Props) {
  const Category = categories[reminder.category];
  const CategoryIcon = Category.icon;
  const day = nextDate.toLocaleDateString("en-GB", { day: "numeric", timeZone: "Africa/Kampala" });
  const month = nextDate.toLocaleDateString("en-GB", {
    month: "short",
    timeZone: "Africa/Kampala",
  });
  const time = reminder.reminder_time?.slice(0, 5);
  return (
    <article className={`rem-card is-${reminder.category} is-${reminder.status}`}>
      <div className="rem-card-body">
        <time
          className="rem-date"
          dateTime={nextDate.toISOString()}
          aria-label={nextDate.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Africa/Kampala",
          })}
        >
          <strong>{day}</strong>
          <span>{month}</span>
          {time && <small>{time}</small>}
        </time>
        <div className="rem-main">
          <div className="rem-title-row">
            <h2>{reminder.title}</h2>
            {reminder.status === "active" ? (
              <span className={`rem-badge is-${urgency.tone}`}>{urgency.label}</span>
            ) : (
              <span className="rem-badge is-muted">
                {reminder.status === "paused" ? "Paused" : "Cancelled"}
              </span>
            )}
          </div>
          {reminder.description && <p className="rem-desc">{reminder.description}</p>}
          <div className="rem-tags">
            <span className="rem-tag is-tone">
              <CategoryIcon />
              {Category.label}
            </span>
            <span className={`rem-tag${reminder.visibility === "admins" ? " is-admin" : ""}`}>
              {reminder.visibility === "public" ? (
                <>
                  <UsersRound />
                  All members
                </>
              ) : reminder.visibility === "admins" ? (
                <>
                  <ShieldCheck />
                  Admins only
                </>
              ) : (
                <>
                  <UserRound />
                  One member
                </>
              )}
            </span>
            {reminder.recurrence !== "none" && (
              <span className="rem-tag">
                <Repeat2 />
                {recurrences[reminder.recurrence]}
              </span>
            )}
          </div>
          {memberName && (
            <p className="rem-person">
              <UserRound />
              <span>{memberName}</span>
            </p>
          )}
        </div>
      </div>
      <div className="rem-actions">
        <button type="button" onClick={onEdit} aria-label={`Edit ${reminder.title}`}>
          <Pencil />
          Edit
        </button>
        {reminder.status !== "cancelled" && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={`${reminder.status === "active" ? "Pause" : "Resume"} ${reminder.title}`}
          >
            {reminder.status === "active" ? (
              <>
                <Pause />
                Pause
              </>
            ) : (
              <>
                <Play />
                Resume
              </>
            )}
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            className="is-danger"
            onClick={onDelete}
            aria-label={`Delete ${reminder.title}`}
          >
            <Trash2 />
            Delete
          </button>
        )}
      </div>
    </article>
  );
}
