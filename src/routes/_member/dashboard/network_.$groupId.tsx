import { createFileRoute } from "@tanstack/react-router";
import { ChatRoom } from "@/components/member-platform/chat";

export const Route = createFileRoute("/_member/dashboard/network_/$groupId")({
  head: () => ({ meta: [{ title: "Chat | NGABO (MMA) Network" }, { name: "robots", content: "noindex" }] }),
  component: ChatRoute,
});

function ChatRoute() {
  const { groupId } = Route.useParams();
  return <ChatRoom groupId={groupId} />;
}
