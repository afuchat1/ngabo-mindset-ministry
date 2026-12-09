import { createFileRoute } from '@tanstack/react-router';
import { MemberCourses } from '@/components/member-platform';

export const Route = createFileRoute('/_member/dashboard/courses')({
  head: () => ({ meta: [{ title: 'Courses | NGABO (MMA) Member Space' }, { name: 'description', content: 'Browse your NGABO ministry courses and learning materials.' }, { property: 'og:title', content: 'Courses | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Browse your NGABO ministry courses and learning materials.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: MemberCourses,
});
