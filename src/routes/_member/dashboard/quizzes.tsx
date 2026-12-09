import { createFileRoute } from '@tanstack/react-router';
import { MemberQuizzes } from '@/components/member-platform';

export const Route = createFileRoute('/_member/dashboard/quizzes')({
  head: () => ({ meta: [{ title: 'Quizzes | NGABO (MMA) Member Space' }, { name: 'description', content: 'Complete quizzes for your NGABO ministry courses.' }, { property: 'og:title', content: 'Quizzes | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Complete quizzes for your NGABO ministry courses.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: MemberQuizzes,
});
