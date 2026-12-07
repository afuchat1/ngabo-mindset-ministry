import { createFileRoute } from "@tanstack/react-router";
import { ChatList } from "@/components/member-platform/chat";
import { MemberWorkspace } from "@/components/member-platform/shared";

export const Route = createFileRoute("/_member/dashboard/network")({
  component: NetworkRoute,
});

function NetworkRoute() {
  return <MemberWorkspace active="/dashboard/network" title="Chats" kicker="COMMUNITY" description="Your conversations in one place."><ChatList /></MemberWorkspace>;
}
