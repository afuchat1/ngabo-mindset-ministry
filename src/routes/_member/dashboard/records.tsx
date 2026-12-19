import { createFileRoute } from "@tanstack/react-router";
import { MemberRecords } from "@/components/member-platform";

export const Route = createFileRoute("/_member/dashboard/records")({
  head: () => ({
    meta: [
      { title: "Reports & Certificates | NGABO (MMA) Member Space" },
      {
        name: "description",
        content:
          "Read your NGABO course performance reports, download your certificates and catch up on ministry newsletters.",
      },
      { property: "og:title", content: "Reports & Certificates | NGABO (MMA) Member Space" },
      {
        property: "og:description",
        content:
          "Read your NGABO course performance reports, download your certificates and catch up on ministry newsletters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MemberRecords,
});
