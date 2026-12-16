import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { getAccess } from '@/lib/access';

export const Route = createFileRoute('/_authenticated')({
  ssr: false,
  beforeLoad: async () => {
    const access = await getAccess();
    if (!access.userId || !access.isTeam) throw redirect({ to: '/auth' });
    return { appRole: access.roles.admin ? ('admin' as const) : ('support' as const) };
  },
  component: Outlet,
});
