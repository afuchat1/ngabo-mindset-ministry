import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { unread_count: 0, unread_ticket_ids: [], items: [] } }),
  queryOptions: (options: unknown) => options,
}));
vi.mock("@/lib/member-platform.functions", () => ({ getMemberInbox: vi.fn() }));
vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberSupportTickets: () => ({ data: [], isPending: false }),
  useCreateMemberSupportTicket: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplyToMemberSupportTicket: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMarkMemberInboxTicketRead: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "member-1" } } }) },
    channel: () => ({ on: () => ({ subscribe: () => undefined }) }),
    removeChannel: () => undefined,
  },
}));
vi.mock("@/components/member-platform/inbox-reads", () => ({
  latestMemberMessageId: () => null,
  markAdminInboxRead: vi.fn(),
}));

import { SupportChatWorkspace, type SupportChatTicket } from "@/components/member-platform/support-chat";

Element.prototype.scrollIntoView = () => undefined;

const baseTicket: SupportChatTicket = {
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
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("support chat unread until reply", () => {
  it("keeps team replies counted until the member replies", async () => {
    const { rerender } = render(
      <SupportChatWorkspace viewer="member" tickets={[baseTicket]} onSend={async () => undefined} />,
    );

    const row = () => screen.getByRole("button", { name: /Certificate question/ });
    expect(within(row()).getByLabelText("1 unread message")).toBeInTheDocument();

    // Opening the conversation does not clear the unread count.
    fireEvent.click(row());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByLabelText("Back to conversations"));
    expect(within(row()).getByLabelText("1 unread message")).toBeInTheDocument();

    // Once the member answers, the count clears.
    const answered: SupportChatTicket = {
      ...baseTicket,
      messages: [
        ...baseTicket.messages,
        {
          id: "msg-3",
          sender_role: "member",
          body: "Found it, thank you.",
          created_at: "2026-12-20T09:10:00.000Z",
        },
      ],
    };
    rerender(
      <SupportChatWorkspace viewer="member" tickets={[answered]} onSend={async () => undefined} />,
    );
    expect(within(row()).queryByLabelText(/unread message/)).toBeNull();

    // A new team reply after the member's answer counts again.
    const followUp: SupportChatTicket = {
      ...answered,
      messages: [
        ...answered.messages,
        {
          id: "msg-4",
          sender_role: "support",
          body: "You are welcome.",
          created_at: "2026-12-20T09:15:00.000Z",
        },
      ],
    };
    rerender(
      <SupportChatWorkspace viewer="member" tickets={[followUp]} onSend={async () => undefined} />,
    );
    expect(within(row()).getByLabelText("1 unread message")).toBeInTheDocument();
  });
});
