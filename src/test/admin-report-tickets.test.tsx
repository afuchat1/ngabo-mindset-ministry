import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  reports: [] as Array<Record<string, unknown>>,
  members: [] as Array<Record<string, unknown>>,
  courses: [] as Array<Record<string, unknown>>,
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/components/member-platform/use-credentials", () => ({
  useAdminCredentials: () => ({
    data: { reports: fixture.reports, members: fixture.members, courses: fixture.courses },
    isPending: false,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useSaveCourseReport: () => ({ mutateAsync: fixture.save, isPending: false }),
  useDeleteCourseReport: () => ({ mutateAsync: fixture.remove, isPending: false }),
}));

// The page links to the other admin sections; the test only needs the targets.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string;
    params?: { section?: string };
    children: React.ReactNode;
  }) => (
    <a href={to.replace("$section", params?.section ?? "")} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/member-platform/rich-text-editor", () => ({
  RichTextEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea aria-label="Full report" value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

import { AdminReportsPage } from "@/components/member-platform/admin-reports-page";

const alice = {
  user_id: "u1",
  first_name: "Alice",
  last_name: "Achieng",
  email: "alice@example.com",
};
const bob = { user_id: "u2", first_name: "Bob", last_name: "Byaruhanga", email: "bob@example.com" };

function report(overrides: Record<string, unknown>) {
  return {
    id: "r1",
    user_id: "u1",
    course_id: null,
    title: "First ticket",
    summary: "Alice summary",
    body: "<p>Alice full body</p>",
    performance: "Very good",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    member: alice,
    course_title: "Foundations",
    ...overrides,
  };
}

function tile(label: string) {
  const element = screen.getByText(label).closest(".mp-admin-stat");
  if (!element) throw new Error(`No stat tile for ${label}`);
  return element as HTMLElement;
}

afterEach(() => {
  cleanup();
  fixture.reports = [];
  fixture.members = [alice, bob];
  fixture.courses = [];
  fixture.save.mockReset();
  fixture.remove.mockReset();
});

describe("Report tickets workspace", () => {
  it("summarises the tickets, this month and the members covered", () => {
    fixture.reports = [
      report({}),
      report({
        id: "r2",
        user_id: "u2",
        title: "Second ticket",
        performance: "Needs improvement",
        body: "<p>Bob full body</p>",
        member: bob,
        course_title: null,
        created_at: "2020-01-05T00:00:00.000Z",
      }),
    ];
    render(<AdminReportsPage />);

    expect(within(tile("Total tickets")).getByText("2")).toBeInTheDocument();
    expect(within(tile("Written this month")).getByText("1")).toBeInTheDocument();
    expect(within(tile("Members covered")).getByText("2")).toBeInTheDocument();
  });

  it("narrows the list with the performance filter and the search field", () => {
    fixture.reports = [
      report({}),
      report({
        id: "r2",
        user_id: "u2",
        title: "Second ticket",
        performance: "Needs improvement",
        member: bob,
        course_title: null,
      }),
    ];
    render(<AdminReportsPage />);

    fireEvent.change(screen.getByLabelText("Filter by performance"), {
      target: { value: "Needs improvement" },
    });
    expect(screen.getByText("Second ticket")).toBeInTheDocument();
    expect(screen.queryByText("First ticket")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter by performance"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Search reports"), { target: { value: "alice" } });
    expect(screen.getByText("First ticket")).toBeInTheDocument();
    expect(screen.queryByText("Second ticket")).not.toBeInTheDocument();
  });

  it("opens a full ticket with the report body and the links to the other sections", () => {
    fixture.reports = [report({})];
    render(<AdminReportsPage />);

    fireEvent.click(screen.getByLabelText("Open report ticket: First ticket"));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Alice full body")).toBeInTheDocument();
    expect(within(dialog).getByText("Alice summary")).toBeInTheDocument();
    expect(within(dialog).getByText("Support tickets").closest("a")).toHaveAttribute(
      "href",
      "/admin/support",
    );
    expect(within(dialog).getByText("Letters").closest("a")).toHaveAttribute("href", "/admin/letters");

    fireEvent.click(within(dialog).getByRole("button", { name: /Edit/ }));
    expect(screen.getByText("Edit report ticket")).toBeInTheDocument();
    expect(screen.getByLabelText("Member")).toHaveValue("u1");
  });
});
