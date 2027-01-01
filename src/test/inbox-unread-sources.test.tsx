import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  client: { invalidateQueries: vi.fn(), cancelQueries: vi.fn(), clear: vi.fn() },
  navigate: vi.fn(),
  notifications: [] as Array<Record<string, unknown>>,
  groups: [] as Array<Record<string, unknown>>,
  records: { reports: [] as Array<Record<string, unknown>>, certificates: [] as Array<Record<string, unknown>>, newsletters: [] as Array<Record<string, unknown>> },
  previews: {} as Record<string, Array<Record<string, unknown>>>,
  tickets: [] as Array<Record<string, unknown>>,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>{children}</a>
  ),
  useNavigate: () => fixture.navigate,
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options?: { queryKey?: unknown[] }) => {
    const key = options?.queryKey?.[0];
    const data =
      key === "member-notifications" ? fixture.notifications
      : key === "chat-groups" ? fixture.groups
      : key === "member-credentials" ? fixture.records
      : key === "report-ticket-previews" ? { last: {}, all: fixture.previews }
      : { items: [], unread_count: 0 };
    return { data, isPending: false, isError: false };
  },
  useQueryClient: () => fixture.client,
}));
vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberDashboard: () => ({ data: { profile: null } }),
  useMemberSupportTickets: () => ({ data: fixture.tickets, isPending: false, isError: false }),
}));
vi.mock("@/lib/member-platform.functions", () => ({ getMemberInbox: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signOut: vi.fn(),
      getUser: async () => ({ data: { user: { id: "me" } } }),
    },
    from: () => ({ update: vi.fn() }),
  },
}));
vi.mock("@/components/member-platform/support-fab", () => ({ SupportFab: () => null }));
vi.mock("@/components/developer-credit", () => ({ DeveloperCredit: () => null }));
vi.mock("@/components/member-platform/prefetch", () => ({
  prefetchMemberRoute: vi.fn(),
  prefetchAdminSection: vi.fn(),
}));

import { MemberWorkspace } from "@/components/member-platform/shared";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  fixture.notifications = [];
  fixture.groups = [];
  fixture.records = { reports: [], certificates: [], newsletters: [] };
  fixture.previews = {};
  fixture.tickets = [];
});

describe("member inbox unread sources", () => {
  it("counts group, support, report and record unread items from existing data", async () => {
    fixture.groups = [
      {
        id: "g1",
        name: "Prayer team",
        joined: true,
        messages: [
          { user_id: "other", body: "Newest word", created_at: "2027-01-01T10:05:00.000Z" },
          { user_id: "other", body: "Earlier word", created_at: "2027-01-01T10:00:00.000Z" },
          { user_id: "me", body: "My reply", created_at: "2026-12-31T10:00:00.000Z" },
        ],
      },
      { id: "g2", name: "Choir", joined: false, messages: [] },
    ];
    fixture.tickets = [
      {
        id: "t1",
        subject: "Certificate question",
        updated_at: "2027-01-01T09:00:00.000Z",
        messages: [
          { sender_role: "member", body: "Help", created_at: "2026-12-30T09:00:00.000Z" },
          { sender_role: "support", body: "Here to help", created_at: "2027-01-01T09:00:00.000Z" },
        ],
      },
    ];
    fixture.records = {
      reports: [{ id: "r1", title: "Foundations report", created_at: "2026-12-20T09:00:00.000Z" }],
      certificates: [{ id: "c1", course_title: "Foundations", achievement: "Completed", created_at: "2026-12-01T09:00:00.000Z" }],
      newsletters: [],
    };
    fixture.previews = {
      r1: [
        { report_id: "r1", author_id: "admin-1", author_role: "admin", body: "Well done", created_at: "2027-01-01T08:00:00.000Z" },
        { report_id: "r1", author_id: "me", author_role: "member", body: "Thank you", created_at: "2026-12-25T08:00:00.000Z" },
      ],
    };
    fixture.notifications = [
      {
        id: "n1",
        title: "Weekly news",
        body: "A new newsletter",
        created_at: "2027-01-01T07:00:00.000Z",
        read_at: null,
        entity_type: "newsletter",
        entity_id: "e1",
        notification_type: "newsletter",
      },
    ];

    render(
      <MemberWorkspace active="/dashboard" title="Overview">
        <p>Member content</p>
      </MemberWorkspace>,
    );

    // Inbox badge counts every unread source: 2 group + 1 support + 1 report + 1 certificate + 1 notification.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Inbox, 6 unread messages" })).toBeInTheDocument(),
    );

    // Community dropdown shows the combined unread group messages beside Groups.
    fireEvent.click(screen.getByRole("button", { name: /Community/ }));
    const groupsLink = screen.getByRole("link", { name: /Groups/ });
    expect(groupsLink.textContent).toContain("2");
    fireEvent.click(screen.getByRole("button", { name: /Community/ }));

    fireEvent.click(screen.getByRole("button", { name: /Inbox/ }));
    expect(screen.getByText("Prayer team")).toBeInTheDocument();
    expect(screen.getByText("Certificate question")).toBeInTheDocument();
    expect(screen.getByText("Foundations report")).toBeInTheDocument();
    expect(screen.getByText("Foundations")).toBeInTheDocument();
    expect(screen.getByText("Weekly news")).toBeInTheDocument();
  });
});
