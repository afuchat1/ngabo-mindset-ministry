import { createFileRoute } from '@tanstack/react-router';
import { MemberDashboard } from '@/components/member-platform';

export const Route = createFileRoute('/_member/dashboard/')({
  head: () => ({ meta: [{ title: 'Overview | NGABO (MMA) Member Space' }, { name: 'description', content: 'Your NGABO member dashboard, learning, and community activity.' }, { property: 'og:title', content: 'Overview | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Your NGABO member dashboard, learning, and community activity.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: MemberDashboard,
});
