import { createFileRoute } from "@tanstack/react-router";
import { SharedCoursePage } from "@/components/member-platform/shared-course-page";

export const Route = createFileRoute("/share/course/$token")({
  head: () => ({
    meta: [
      { title: "Shared course | NGABO (MMA) Network & Ministries" },
      { name: "description", content: "A course shared by NGABO (MMA) Network & Ministries." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SharedCourseRoute,
});

function SharedCourseRoute() {
  const { token } = Route.useParams();
  return <SharedCoursePage token={token} />;
}
