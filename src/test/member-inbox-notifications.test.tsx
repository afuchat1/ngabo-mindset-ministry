import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  client: { invalidateQueries: vi.fn(), cancelQueries: vi.fn(), clear: vi.fn() },
  navigate: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  notifications: [] as Array<Record<string, unknown>>,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>{children}</a>
  ),
  useNavigate: () => fixture.navigate,
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options?: { queryKey?: unknown[] }) => ({
    data: options?.queryKey?.[0] === "member-notifications" ? fixture.notifications : { items: [], unread_count: 0 },
    isPending: false,
    isError: false,
  }),
  useQueryClient: () => fixture.client,
}));
vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberDashboard: () => ({ data: { profile: null } }),
  useMemberSupportTickets: () => ({ data: [] }),
}));
vi.mock("@/lib/member-platform.functions", () => ({ getMemberInbox: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { signOut: vi.fn(), getUser: vi.fn() },
    from: () => ({ update: fixture.update }),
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
});

function renderWorkspace() {
  return render(
    <MemberWorkspace active="/dashboard" title="Overview">
      <p>Member content</p>
    </MemberWorkspace>,
  );
}

describe("member inbox notifications", () => {
  it("shows the kind of each update and clears it after it is opened", async () => {
    fixture.eq.mockResolvedValue({ error: null });
    fixture.update.mockReturnValue({ eq: fixture.eq });
    fixture.notifications = [
      {
        id: "n1",
        title: "Weekly news",
        body: "A new ministry newsletter was sent to members.",
        created_at: new Date().toISOString(),
        read_at: null,
        entity_type: "newsletter",
        entity_id: "e1",
        notification_type: "newsletter",
      },
      {
        id: "n2",
        title: "Foundations report",
        body: "A team reply",
        created_at: new Date().toISOString(),
        read_at: null,
        entity_type: "course_report",
        entity_id: "r1",
        notification_type: "report_reply",
      },
    ];
    renderWorkspace();

    fireEvent.click(screen.getByRole("button", { name: /Inbox/ }));
    expect(screen.getByText("Weekly news")).toBeInTheDocument();
    expect(screen.getByText("Newsletter")).toBeInTheDocument();
    expect(screen.getByText("Report")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Weekly news"));

    await waitFor(() => expect(fixture.update).toHaveBeenCalledWith({ read_at: expect.any(String) }));
    expect(fixture.eq).toHaveBeenCalledWith("id", "n1");
    await waitFor(() =>
      expect(fixture.navigate).toHaveBeenCalledWith({ to: "/dashboard/records" }),
    );
    expect(fixture.client.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["member-notifications"] });
  });
});
