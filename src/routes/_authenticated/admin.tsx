import { createFileRoute, Outlet, Navigate, useRouterState } from '@tanstack/react-router';
import { SupportTeamDashboard } from '@/components/member-platform/support-team-dashboard';

export const Route = createFileRoute('/_authenticated/admin')({ head: () => ({ meta: [{ title: 'Administration | NGABO (MMA)' }, { name: 'description', content: 'Manage NGABO ministry operations, members, learning and content.' }, { property: 'og:title', content: 'Events & announcements | NGABO (MMA)' }, { property: 'og:description', content: 'Manage ministry operations, members, learning and content.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }), component: AdminPage });

function AdminPage() {
  const { appRole } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (appRole === "support") return <SupportTeamDashboard />;
  return pathname === "/admin" ? <Navigate to="/admin/$section" params={{ section: 'overview' }} /> : <Outlet />;
}

