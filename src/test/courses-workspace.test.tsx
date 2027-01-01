import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  courses: [] as Array<Record<string, unknown>>,
  admin: null as unknown,
  saveCourse: vi.fn(),
  deleteCourse: vi.fn(),
  deleteQuiz: vi.fn(),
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
  useCourseComments: () => ({
    data: [],
    isPending: false,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useAddCourseComment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteCourseComment: () => ({ mutateAsync: vi.fn(), isPending: false }),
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
  useDeleteAdminCourse: () => ({ mutateAsync: fixture.deleteCourse, isPending: false }),
  useDeleteAdminQuiz: () => ({ mutateAsync: fixture.deleteQuiz, isPending: false }),
  useReplyToSupportTicketAsAdmin: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReviewMemberApproval: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveAdminCourse: () => ({ mutateAsync: fixture.saveCourse, isPending: false }),
  useSaveAdminQuiz: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveAdminBankQuestion: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAdminBankQuestion: () => ({ mutateAsync: vi.fn(), isPending: false }),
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
import { CoursePreview } from "@/components/member-platform/course-preview";
import type { CourseInput } from "@/lib/member-platform";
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
  fixture.saveCourse.mockReset();
  fixture.deleteCourse.mockReset();
  fixture.deleteQuiz.mockReset();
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

  // Archiving hides a course; deleting it is the permanent step, offered only
  // once the course is archived and only after the administrator confirms.
  it("deletes an archived course only after it is confirmed", async () => {
    fixture.admin = adminData();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="courses" />
      </QueryClientProvider>,
    );

    expect(screen.queryByRole("button", { name: /delete foundations/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /delete leadership/i }));

    expect(await screen.findByText(/delete this course permanently/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^delete course$/i }));

    await waitFor(() => expect(fixture.deleteCourse).toHaveBeenCalledWith("c2"));
  });

  it("deletes an archived quiz only after it is confirmed", async () => {
    fixture.admin = {
      ...adminData(),
      quizzes: [
        { id: "q1", course_id: "c1", title: "Reflection", description: "", is_active: false },
      ],
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="quizzes" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /delete reflection/i }));

    expect(await screen.findByText(/delete this quiz permanently/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^delete quiz$/i }));

    await waitFor(() => expect(fixture.deleteQuiz).toHaveBeenCalledWith("q1"));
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

  // A course is not a form that asks for all three: the administrator adds the
  // lesson notes, an audio link, a video link — or only the ones they have.
  it("saves a course that carries both an audio and a video lesson", async () => {
    fixture.admin = adminData();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="courses" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /edit foundations/i }));
    fireEvent.change(screen.getByLabelText("Audio lesson link (optional)"), {
      target: { value: "https://cdn.example.com/lesson.mp3" },
    });
    fireEvent.change(screen.getByLabelText("Video lesson link (optional)"), {
      target: { value: "https://cdn.example.com/lesson.mp4" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save & preview/i }));

    await screen.findByText("Preview and share");
    const payload = fixture.saveCourse.mock.calls[0]?.[0] as CourseInput;
    expect(payload.audio_url).toBe("https://cdn.example.com/lesson.mp3");
    expect(payload.video_url).toBe("https://cdn.example.com/lesson.mp4");
    expect(payload.content_format).toBe("video");
  });

  it("streams an MMRadio UG station without storing or showing its address", async () => {
    fixture.admin = adminData();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="courses" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /edit foundations/i }));
    fireEvent.change(screen.getByLabelText("Audio lesson (optional)"), {
      target: { value: "mmradio" },
    });

    const station = screen.getByLabelText("Station") as HTMLSelectElement;
    expect(station.value).toBe("english");
    expect(screen.getByRole("option", { name: "English — Active" })).toBeEnabled();
    expect(screen.getByRole("option", { name: "Luganda — Inactive" })).toBeEnabled();
    expect(document.querySelector("audio")?.getAttribute("src")).toBe(
      "/api/radio-stream?station=english",
    );
    expect(document.body.innerHTML).not.toContain("mmradioug.org");

    fireEvent.click(screen.getByRole("button", { name: /save & preview/i }));

    await screen.findByText("Preview and share");
    const payload = fixture.saveCourse.mock.calls[0]?.[0] as CourseInput;
    expect(payload.audio_station).toBe("english");
    expect(payload.audio_url).toBeNull();
    expect(payload.content_format).toBe("audio");
  });

  it("saves an audio-only course without asking for a video", async () => {
    fixture.admin = adminData();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminLearningSection fixedSection="courses" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /edit foundations/i }));
    fireEvent.change(screen.getByLabelText("Audio lesson link (optional)"), {
      target: { value: "https://cdn.example.com/lesson.mp3" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save & preview/i }));

    await screen.findByText("Preview and share");
    const payload = fixture.saveCourse.mock.calls[0]?.[0] as CourseInput;
    expect(payload.audio_url).toBe("https://cdn.example.com/lesson.mp3");
    expect(payload.video_url).toBeNull();
    expect(payload.content_format).toBe("audio");
  });
});

describe("Course preview", () => {
  const base = {
    title: "Walking in purpose",
    description: "",
    banner_url: null,
    price: 0,
    currency: "UGX",
  };

  it("plays the audio and the video a course carries", () => {
    render(
      <CoursePreview
        course={{
          ...base,
          audio_url: "https://cdn.example.com/lesson.mp3",
          video_url: "https://cdn.example.com/lesson.mp4",
          body_html: "<p>Read this first.</p>",
        }}
      />,
    );

    expect(document.querySelector("audio")).toBeTruthy();
    expect(document.querySelector("video")).toBeTruthy();
    expect(screen.getByText("Read this first.")).toBeInTheDocument();
    expect(screen.getByText("Audio & video")).toBeInTheDocument();
  });

  it("plays an MMRadio UG lesson through the private stream path", () => {
    render(
      <CoursePreview
        course={{
          ...base,
          audio_url: null,
          audio_station: "english",
          body_html: "<p>Listen in.</p>",
        }}
      />,
    );

    const player = document.querySelector("audio");
    expect(player?.getAttribute("src")).toBe("/api/radio-stream?station=english");
    expect(screen.getByText("MMRadio UG · English")).toBeInTheDocument();
    expect(screen.getByText("Audio")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("mmradioug.org");
  });

  it("shows written notes alone when a course has no media", () => {
    render(
      <CoursePreview
        course={{ ...base, content_format: "text", body_html: "<p>Read this first.</p>" }}
      />,
    );

    expect(document.querySelector("audio")).toBeNull();
    expect(document.querySelector("video")).toBeNull();
    expect(screen.getByText("Read this first.")).toBeInTheDocument();
    expect(screen.queryByText(/has not been added yet/i)).not.toBeInTheDocument();
  });
});
