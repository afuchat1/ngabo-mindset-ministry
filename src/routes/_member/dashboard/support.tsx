import { createFileRoute } from '@tanstack/react-router';
import { MemberSupport } from '@/components/member-platform';

export const Route = createFileRoute('/_member/dashboard/support')({
  validateSearch: (search: Record<string, unknown>): { ticket?: string | undefined } => ({
    ticket: typeof search['ticket'] === 'string' ? search['ticket'] : undefined,
  }),
  head: () => ({ meta: [{ title: 'Support | NGABO (MMA) Member Space' }, { name: 'description', content: 'Open and follow your NGABO member support conversations.' }, { property: 'og:title', content: 'Support | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Open and follow your NGABO member support conversations.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { property: 'robots', content: 'noindex' }] }),
  component: MemberSupportRoute,
});

function MemberSupportRoute() {
  const { ticket } = Route.useSearch();
  return <MemberSupport ticketId={ticket} />;
}
