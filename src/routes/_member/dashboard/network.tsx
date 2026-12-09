import { createFileRoute } from "@tanstack/react-router";
import { ChatList } from "@/components/member-platform/chat";
import { MemberWorkspace } from "@/components/member-platform/shared";

export const Route = createFileRoute("/_member/dashboard/network")({
  head: () => ({ meta: [{ title: 'Chats | NGABO (MMA) Member Space' }, { name: 'description', content: 'Your NGABO community conversations and group chat rooms.' }, { property: 'og:title', content: 'Chats | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Your NGABO community conversations and group chat rooms.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: NetworkRoute,
});

function NetworkRoute() {
  return <MemberWorkspace active="/dashboard/network" title="Chats" kicker="COMMUNITY" description="Your conversations in one place."><ChatList /></MemberWorkspace>;
}
