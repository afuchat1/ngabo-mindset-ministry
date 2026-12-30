import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  courses: [] as Array<Record<string, unknown>>,
  admin: null as unknown,
}));

vi.mock("@/components/member-platform/use-platform", () => ({
  useMemberCourses: () => ({
    data: fixture.courses,
    isPending: false,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useEnrollInFreeCourse: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMemberDashboard: () => ({
    data: { counts: {} },
    isPending: true,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useMemberQuiz: () => ({
    data: null,
    isPending: false,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useMemberQuizzes: () => ({
    data: null,
    isPending: true,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useSubmitMemberQuiz: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateMemberProfile: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAdminPlatformData: () => ({
    data: fixture.admin,
    isPending: false,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useArchiveAdminCourse: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useArchiveAdminQuiz: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplyToSupportTicketAsAdmin: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReviewMemberApproval: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveAdminCourse: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveAdminQuiz: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

// The workspace shell and the shared states are not what these two pages are about.
vi.mock("@/components/member-platform/shared", () => ({
  MemberWorkspace: ({ children }: { children?: unknown }) => children,
  EmptyState: ({ title }: { title: string }) => title,
  ErrorState: ({ message }: { message?: string }) => message ?? "error",
  LoadingState: ({ label }: { label: string }) => label,
  SectionHeading: ({ title }: { title: string }) => title,
  StatusPill: ({ status }: { status: string }) => status,
  PageLink: ({ children }: { children?: unknown }) => children,
}));

import { AdminLearningSection } from "@/components/member-platform/admin-learning-section";
import { MemberCourses } from "@/components/member-platform/member-pages";

const memberCourses = [
  {
    id: "c1",
    title: "Foundations",
    description: "Start here",
    price: 0,
    currency: "UGX",
    enrolled: false,
    checkoutAvailable: true,
  },
  {
    id: "c2",
    title: "Leadership",
    description: "Lead well",
    price: 25000,
    currency: "UGX",
    enrolled: false,
    checkoutAvailable: false,
  },
  {
    id: "c3",
    title: "Mentoring",
    description: "Guide others",
    price: 0,
    currency: "UGX",
    enrolled: true,
    checkoutAvailable: true,
  },
];

function adminData() {
  return {
    profiles: [],
    roles: [],
    approvals: [],
    tickets: [],
    quizzes: [],
    enrollments: 0,
    counts: { pendingApprovals: 0, openTickets: 0, activeCourses: 1, activeQuizzes: 0, members: 4 },
    courses: [
      {
        id: "c1",
        title: "Foundations",
        description: "Start here",
        price: 0,
        currency: "UGX",
        is_active: true,
        created_at: "2024-01-04T00:00:00.000Z",
      },
      {
        id: "c2",
        title: "Leadership",
        description: "Lead well",
        price: 25000,
        currency: "UGX",
        is_active: false,
        created_at: "2024-02-11T00:00:00.000Z",
      },
    ],
  };
}

function tile(label: string) {
  const element = screen.getByText(label).closest(".mp-admin-stat");
  if (!element) throw new Error(`No stat tile for ${label}`);
  return element as HTMLElement;
}

afterEach(() => {
  cleanup();
  fixture.courses = [];
  fixture.admin = null;
});

describe("Member courses page", () => {
  it("summarises the catalogue and marks each course clearly", () => {
    fixture.courses = memberCourses;
    render(<MemberCourses />);

    const summary = Array.from(document.querySelectorAll(".mp-course-summary-item"));
    expect(summary.map((item) => item.textContent)).toEqual([
      "3Courses available",
      "1Joined",
      "2Free to join",
    ]);

    expect(screen.getByText("Free course")).toBeInTheDocument();
    expect(screen.getByText("Paid course")).toBeInTheDocument();
    expect(screen.getByText("Mentoring").closest(".mp-learning-card")).toHaveTextContent("Joined");
  });

  it("narrows the list with the search field", () => {
    fixture.courses = memberCourses;
    render(<MemberCourses />);

    fireEvent.change(screen.getByLabelText("Search courses"), { target: { value: "leader" } });

    expect(screen.getByText("Leadership")).toBeInTheDocument();
    expect(screen.queryByText("Foundations")).not.toBeInTheDocument();
  });
});

describe("Admin course catalogue", () => {
  it("shows the catalogue totals as cards and filters them by search", () => {
    fixture.admin = adminData();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="courses" />
      </QueryClientProvider>,
    );

    expect(tile("Active courses")).toHaveTextContent("1");
    expect(tile("Archived")).toHaveTextContent("1");
    expect(tile("Free courses")).toHaveTextContent("1");
    expect(screen.getByText("Foundations").closest(".mp-course-manage-card")).toHaveTextContent(
      "active",
    );

    fireEvent.change(screen.getByLabelText("Search courses"), { target: { value: "leader" } });

    expect(screen.getByText("Leadership")).toBeInTheDocument();
    expect(screen.queryByText("Foundations")).not.toBeInTheDocument();
  });

  it("opens the two-step studio and previews the course before sharing it", async () => {
    fixture.admin = adminData();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="courses" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /edit foundations/i }));
    fireEvent.change(screen.getByLabelText("Course title"), {
      target: { value: "Walking in purpose" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save & preview/i }));

    expect(await screen.findByText("Preview and share")).toBeInTheDocument();
    expect(screen.getByText("Walking in purpose")).toBeInTheDocument();
  });
});
