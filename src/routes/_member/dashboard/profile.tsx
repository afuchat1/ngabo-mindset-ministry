import { createFileRoute } from '@tanstack/react-router';
import { MemberProfile } from '@/components/member-platform';

export const Route = createFileRoute('/_member/dashboard/profile')({
  head: () => ({ meta: [{ title: 'My profile | NGABO (MMA) Member Space' }, { name: 'description', content: 'Manage your NGABO member profile and account details.' }, { property: 'og:title', content: 'My profile | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Manage your NGABO member profile and account details.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: MemberProfile,
});
