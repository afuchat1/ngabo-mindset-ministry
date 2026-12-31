import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  add: vi.fn(),
  remove: vi.fn(),
  comments: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/components/member-platform/use-platform", () => ({
  useCourseComments: () => ({ data: api.comments, isPending: false, isError: false }),
  useAddCourseComment: () => ({ mutateAsync: api.add, isPending: false }),
  useDeleteCourseComment: () => ({ mutateAsync: api.remove, isPending: false }),
}));

import { CourseComments } from "@/components/member-platform/course-comments";

const comment = {
  id: "cm1",
  course_id: "c1",
  user_id: "u1",
  author_name: "Grace",
  body: "Great lesson",
  created_at: "2026-12-31T10:00:00.000Z",
  can_delete: true,
};

beforeEach(() => {
  api.add.mockReset().mockResolvedValue({});
  api.remove.mockReset().mockResolvedValue({ deleted: true });
  api.comments = [comment];
});

afterEach(cleanup);

it("lists comments and posts a new one", async () => {
  render(<CourseComments courseId="c1" />);

  expect(screen.getByText("Great lesson")).toBeInTheDocument();
  expect(screen.getByText("Grace")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Write a comment"), {
    target: { value: "  New thought  " },
  });
  fireEvent.click(screen.getByRole("button", { name: /post comment/i }));

  await waitFor(() =>
    expect(api.add).toHaveBeenCalledWith({ course_id: "c1", body: "New thought" }),
  );
});

it("deletes a comment the member is allowed to remove", async () => {
  render(<CourseComments courseId="c1" />);

  fireEvent.click(screen.getByRole("button", { name: /delete comment by grace/i }));

  await waitFor(() => expect(api.remove).toHaveBeenCalledWith("cm1"));
});

it("hides the delete control when the comment cannot be removed", () => {
  api.comments = [{ ...comment, can_delete: false }];
  render(<CourseComments courseId="c1" />);

  expect(
    screen.queryByRole("button", { name: /delete comment by grace/i }),
  ).not.toBeInTheDocument();
});
