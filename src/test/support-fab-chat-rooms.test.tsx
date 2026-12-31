import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options?: { queryKey?: unknown[] }) => ({
    data: options?.queryKey?.[0] === "member-notifications" ? [] : { items: [], unread_count: 0 },
    isPending: false,
    isError: false,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn(), cancelQueries: vi.fn(), clear: vi.fn() }),
}));
vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberDashboard: () => ({ data: { profile: null } }),
  useMemberSupportTickets: () => ({ data: [] }),
}));
vi.mock("@/lib/member-platform.functions", () => ({ getMemberInbox: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { signOut: vi.fn(), getUser: vi.fn() },
    from: () => ({ update: vi.fn() }),
  },
}));
vi.mock("@/components/member-platform/support-fab", () => ({
  SupportFab: () => <button type="button">Open support</button>,
}));
vi.mock("@/components/developer-credit", () => ({ DeveloperCredit: () => null }));
vi.mock("@/components/member-platform/prefetch", () => ({
  prefetchMemberRoute: vi.fn(),
  prefetchAdminSection: vi.fn(),
}));

import { MemberWorkspace } from "@/components/member-platform/shared";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderAt(active: string) {
  return render(
    <MemberWorkspace active={active} title="Page">
      <p>Content</p>
    </MemberWorkspace>,
  );
}

describe("support launcher placement", () => {
  it("stays available on ordinary member pages", () => {
    renderAt("/dashboard");
    expect(screen.getByRole("button", { name: "Open support" })).toBeInTheDocument();
  });

  it("is hidden inside the support chat and network chat rooms", () => {
    renderAt("/dashboard/support");
    expect(screen.queryByRole("button", { name: "Open support" })).toBeNull();
    cleanup();
    renderAt("/dashboard/network/group-1");
    expect(screen.queryByRole("button", { name: "Open support" })).toBeNull();
  });
});
