import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { getAccess } from '@/lib/access';

export const Route = createFileRoute('/_member')({
  ssr: false,
  beforeLoad: async () => {
    const access = await getAccess();
    if (!access.userId) throw redirect({ to: '/auth' });
    if (access.isTeam) throw redirect({ to: '/admin' });
    if (!access.emailConfirmed) throw redirect({ to: '/pending-approval' });
    if (!access.profileComplete) throw redirect({ to: '/complete-profile' });
    if (access.destination !== 'member') throw redirect({ to: '/pending-approval' });
  },
  component: Outlet,
});
