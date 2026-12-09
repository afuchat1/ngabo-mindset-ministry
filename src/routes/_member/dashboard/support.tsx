import { createFileRoute } from '@tanstack/react-router';
import { MemberSupport } from '@/components/member-platform';

export const Route = createFileRoute('/_member/dashboard/support')({
  head: () => ({ meta: [{ title: 'Support | NGABO (MMA) Member Space' }, { name: 'description', content: 'Open and follow your NGABO member support conversations.' }, { property: 'og:title', content: 'Support | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Open and follow your NGABO member support conversations.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: MemberSupport,
});
