import { createFileRoute } from "@tanstack/react-router";
import { ChatRoom } from "@/components/member-platform/chat";

export const Route = createFileRoute("/_member/dashboard/network_/$groupId")({
  head: () => ({ meta: [{ title: 'Chat room | NGABO (MMA) Member Space' }, { name: 'description', content: 'Chat with your NGABO community group.' }, { property: 'og:title', content: 'Chat room | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Chat with your NGABO community group.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: ChatRoute,
});

function ChatRoute() {
  const { groupId } = Route.useParams();
  return <ChatRoom groupId={groupId} />;
}
