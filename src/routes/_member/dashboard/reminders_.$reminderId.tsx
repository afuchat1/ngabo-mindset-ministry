import { createFileRoute } from "@tanstack/react-router";
import { ReminderDetails } from "@/components/member-platform/reminder-details";

export const Route = createFileRoute("/_member/dashboard/reminders_/$reminderId")({
  head: () => ({
    meta: [
      { title: "Reminder | NGABO (MMA) Member Space" },
      { name: "description", content: "Read your NGABO member reminder, including its full message, date and schedule." },
      { property: "og:title", content: "Member reminder | NGABO (MMA)" },
      { property: "og:description", content: "Read your NGABO member reminder, including its full message, date and schedule." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReminderRoute,
});

function ReminderRoute() {
  const { reminderId } = Route.useParams();
  return <ReminderDetails reminderId={reminderId} />;
}
