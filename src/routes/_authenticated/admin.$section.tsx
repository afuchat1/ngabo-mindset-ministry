import { createFileRoute, redirect } from "@tanstack/react-router";
import { AdminSectionPage } from "@/components/member-platform/admin-section-page";
import { supabase } from "@/integrations/supabase/client";

const sections = ["overview", "events", "reminders", "members", "support", "finance", "courses", "quizzes", "reports", "certificates", "newsletters", "network", "products", "photos", "updates", "profile"] as const;
type Section = (typeof sections)[number];

export const Route = createFileRoute("/_authenticated/admin/$section")({
  validateSearch: (search: Record<string, unknown>): { ticket?: string | undefined } => ({
    ticket: typeof search['ticket'] === "string" ? search['ticket'] : undefined,
  }),
  beforeLoad: async ({ params }) => {
    const section = params.section as Section;
    if (!sections.includes(section)) throw redirect({ to: "/admin" });
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) throw redirect({ to: "/auth" });
    const { data, error: roleError } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (roleError || !data) throw redirect({ to: "/admin" });
    return { adminSection: section };
  },
  head: ({ params }) => {
    const name = params.section === 'updates' ? 'Updates & Ads' : `${params.section.charAt(0).toUpperCase()}${params.section.slice(1)}`;
    const title = `${name} | NGABO (MMA) Administration`;
    const description = `Manage ${name.toLowerCase()} in the NGABO ministry administration workspace.`;
    return { meta: [{ title }, { name: 'description', content: description }, { property: 'og:title', content: title }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] };
  },
  component: AdminSectionRoute,
});

function AdminSectionRoute() {
  const { adminSection } = Route.useRouteContext();
  const { ticket } = Route.useSearch();
  return <AdminSectionPage section={adminSection} ticket={ticket} />;
}
