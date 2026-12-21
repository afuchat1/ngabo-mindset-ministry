import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { unread_count: 0, unread_ticket_ids: [], items: [] } }),
  // Modules loaded alongside the workspace build their query definitions at import time.
  queryOptions: (options: unknown) => options,
}));
vi.mock("@/lib/member-platform.functions", () => ({ getMemberInbox: vi.fn() }));
vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberSupportTickets: () => ({ data: [], isPending: false }),
  useCreateMemberSupportTicket: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplyToMemberSupportTicket: () => ({ mutateAsync: fixture.send, isPending: false }),
  useMarkMemberInboxTicketRead: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "team-1" } } }) },
    channel: () => ({ on: () => ({ subscribe: () => undefined }) }),
    removeChannel: () => undefined,
  },
}));
vi.mock("@/components/member-platform/inbox-reads", () => ({
  latestMemberMessageId: () => null,
  markAdminInboxRead: vi.fn(),
}));

import { SupportChatWorkspace, type SupportChatTicket } from "@/components/member-platform/support-chat";

// jsdom does not implement scrolling, which the room does when it opens.
Element.prototype.scrollIntoView = () => undefined;

const ticket: SupportChatTicket = {
  id: "ticket-1",
  ticket_number: 12,
  subject: "Certificate question",
  status: "open",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:05:00.000Z",
  member: { first_name: "Grace", last_name: "Namuli", email: "grace@example.com" },
  messages: [
    {
      id: "msg-1",
      sender_role: "member",
      body: "How do I download my certificate?",
      created_at: "2026-12-20T09:00:00.000Z",
    },
    {
      id: "msg-2",
      sender_role: "support",
      body: "Open your member dashboard.",
      created_at: "2026-12-20T09:05:00.000Z",
      reply_to_id: "msg-1",
    },
  ],
};

// jsdom has no PointerEvent, so the swipe is dispatched as a plain event that
// still carries the coordinates React reads.
function swipe(element: Element, type: string, clientX: number, clientY = 40) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { pointerId: 1, pointerType: "touch", button: 0, clientX, clientY });
  fireEvent(element, event);
}

function swipeSurface(messageId: string) {
  const bubble = document.getElementById(`msg-${messageId}`);
  expect(bubble).not.toBeNull();
  return bubble!.parentElement!.parentElement as HTMLElement;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("shows which message a reply answers, and swiping a message answers it", async () => {
  render(
    <SupportChatWorkspace
      viewer="staff"
      tickets={[ticket]}
      onSend={async (input) => {
        await fixture.send(input);
      }}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Grace Namuli/ }));

  // The reply already in the conversation quotes the member's message.
  const quote = await screen.findByRole("button", {
    name: /Go to the message this answers, from Grace Namuli/,
  });
  expect(quote.textContent).toContain("How do I download my certificate?");

  // Swiping the first message to the right starts a reply to it.
  const surface = swipeSurface("msg-1");
  swipe(surface, "pointerdown", 20);
  swipe(surface, "pointermove", 90);
  swipe(surface, "pointerup", 90);

  const bar = await screen.findByText("Replying to Grace Namuli");
  expect(bar).toBeInTheDocument();
  expect(screen.getByText("How do I download my certificate?", { selector: ".chat-reply-bar-text span" })).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Reply to the member"), {
    target: { value: "It is under Certificates." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));

  await waitFor(() =>
    expect(fixture.send).toHaveBeenCalledWith({
      ticket_id: "ticket-1",
      message: "It is under Certificates.",
      attachment: null,
      reply_to: "msg-1",
    }),
  );
});

it("leaves a short drag alone instead of answering", async () => {
  render(
    <SupportChatWorkspace
      viewer="staff"
      tickets={[ticket]}
      onSend={async (input) => {
        await fixture.send(input);
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Grace Namuli/ }));
  const surface = swipeSurface("msg-1");
  swipe(surface, "pointerdown", 20);
  swipe(surface, "pointermove", 30);
  swipe(surface, "pointerup", 30);
  await waitFor(() => expect(screen.queryByText("Replying to Grace Namuli")).not.toBeInTheDocument());
});
