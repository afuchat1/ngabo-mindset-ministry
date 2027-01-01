import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ course: null as unknown }));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: state.course, isPending: false, isError: false }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children?: unknown }) => (
    <a href={to}>{children as React.ReactNode}</a>
  ),
}));

vi.mock("@/components/member-platform/use-platform", () => ({
  useCourseComments: () => ({ data: [], isPending: false, isError: false }),
  useAddCourseComment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteCourseComment: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { CourseShareCard } from "@/components/member-platform/course-share-card";
import { SharedCoursePage } from "@/components/member-platform/shared-course-page";

const base = {
  id: "c1",
  title: "Foundations",
  description: "Start here",
  banner_url: null,
  content_format: "text",
  audio_url: null,
  audio_station: null,
  video_url: null,
  body_html: "<p>Lesson body</p>",
  price: 0,
  currency: "UGX",
  created_at: "2026-12-31T10:00:00.000Z",
};

afterEach(() => {
  cleanup();
  state.course = null;
});

describe("shared course access", () => {
  it("locks a chat course card until the member joins the course", () => {
    state.course = { ...base, can_read: false };
    render(<CourseShareCard token="token-12345678901234567890" />);

    expect(screen.getByText("Join this course to read the lesson")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open courses to join/i })).toHaveAttribute(
      "href",
      "/dashboard/courses",
    );
    expect(screen.queryByText("Lesson body")).not.toBeInTheDocument();
  });

  it("shows the lesson on a shared page only after the member joins", () => {
    state.course = { ...base, can_read: false };
    const { rerender } = render(<SharedCoursePage token="token-12345678901234567890" />);

    expect(screen.getByText(/join this course to read the lesson/i)).toBeInTheDocument();
    expect(screen.queryByText("Lesson body")).not.toBeInTheDocument();

    state.course = { ...base, can_read: true };
    rerender(<SharedCoursePage token="token-12345678901234567890" />);

    expect(screen.getByText("Lesson body")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download pdf/i })).toBeInTheDocument();
  });
});
