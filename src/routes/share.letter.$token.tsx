import { createFileRoute } from "@tanstack/react-router";
import { SharedLetterPage } from "@/components/member-platform/shared-letter-page";

export const Route = createFileRoute("/share/letter/$token")({
  head: () => ({
    meta: [
      { title: "Shared letter | NGABO (MMA) Network & Ministries" },
      {
        name: "description",
        content: "A letter shared by NGABO (MMA) Network & Ministries.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SharedLetterRoute,
});

function SharedLetterRoute() {
  const { token } = Route.useParams();
  return <SharedLetterPage token={token} />;
}
