import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ client: { invalidateQueries: vi.fn(), cancelQueries: vi.fn(), clear: vi.fn() } }));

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
  useQueryClient: () => fixture.client,
}));
vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberDashboard: () => ({ data: { profile: null } }),
  useMemberSupportTickets: () => ({ data: [] }),
}));
vi.mock("@/lib/member-platform.functions", () => ({ getMemberInbox: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signOut: vi.fn(), getUser: vi.fn() }, from: () => ({}) },
}));
vi.mock("@/components/member-platform/support-fab", () => ({ SupportFab: () => null }));
vi.mock("@/components/developer-credit", () => ({ DeveloperCredit: () => null }));
vi.mock("@/components/member-platform/prefetch", () => ({
  prefetchMemberRoute: vi.fn(),
  prefetchAdminSection: vi.fn(),
}));

import { prefetchMemberRoute } from "@/components/member-platform/prefetch";
import { MemberWorkspace } from "@/components/member-platform/shared";

afterEach(cleanup);

function renderWorkspace() {
  return render(
    <MemberWorkspace active="/dashboard" title="Overview">
      <p>Member content</p>
    </MemberWorkspace>,
  );
}

describe("member navigation prefetching", () => {
  it("warms a page as soon as its header link is pointed at", () => {
    renderWorkspace();

    fireEvent.mouseOver(screen.getByRole("link", { name: /Overview/ }));

    expect(prefetchMemberRoute).toHaveBeenCalledWith(fixture.client, "/dashboard");
  });

  it("warms a whole menu group when it opens on a touch screen", () => {
    renderWorkspace();

    fireEvent.click(screen.getByRole("button", { name: /Learning/ }));

    expect(prefetchMemberRoute).toHaveBeenCalledWith(fixture.client, "/dashboard/courses");
    expect(prefetchMemberRoute).toHaveBeenCalledWith(fixture.client, "/dashboard/quizzes");
    expect(prefetchMemberRoute).toHaveBeenCalledWith(fixture.client, "/dashboard/records");
  });
});
