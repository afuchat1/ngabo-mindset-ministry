import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  reports: [] as Array<Record<string, unknown>>,
  members: [] as Array<Record<string, unknown>>,
  courses: [] as Array<Record<string, unknown>>,
  save: vi.fn(),
  remove: vi.fn(),
  insert: vi.fn(async () => ({ error: null })),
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

// The workspace reads the conversation and its previews through queries; the
// test supplies the tickets and checks what the thread does with them.
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isPending: false, isError: false, error: null }),
  useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: () => Promise.resolve() }),
  queryOptions: (options: unknown) => options,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "admin-1" } } }) },
    channel: () => ({ on: () => ({ subscribe: () => undefined }) }),
    removeChannel: () => undefined,
    from: () => ({ insert: fixture.insert }),
  },
}));

vi.mock("@/components/member-platform/rich-text-editor", () => ({
  RichTextEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea
      aria-label="Full report"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

import { AdminReportsPage } from "@/components/member-platform/admin-reports-page";

// jsdom does not implement scrolling, which the open conversation does.
Element.prototype.scrollIntoView = () => undefined;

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

function openTicket(name: string) {
  const row = screen.getByText(name).closest("button");
  if (!row) throw new Error(`No conversation row for ${name}`);
  fireEvent.click(row);
  return screen.getByRole("dialog");
}

afterEach(() => {
  cleanup();
  fixture.reports = [];
  fixture.members = [alice, bob];
  fixture.courses = [];
  fixture.save.mockReset();
  fixture.remove.mockReset();
  fixture.insert.mockClear();
});

describe("Report tickets as conversations", () => {
  it("lists every ticket as a conversation with the member and the report preview", () => {
    fixture.reports = [
      report({}),
      report({
        id: "r2",
        user_id: "u2",
        title: "Second ticket",
        summary: "Bob summary",
        body: "<p>Bob full body</p>",
        member: bob,
        course_title: null,
      }),
    ];
    render(<AdminReportsPage />);

    expect(screen.getByText("Alice Achieng")).toBeInTheDocument();
    expect(screen.getByText("Bob Byaruhanga")).toBeInTheDocument();
    expect(screen.getByText("First ticket · Alice summary")).toBeInTheDocument();
    expect(screen.getByLabelText("Search report tickets")).toBeInTheDocument();
  });

  it("narrows the conversations with the performance filter and the search field", () => {
    fixture.reports = [
      report({}),
      report({
        id: "r2",
        user_id: "u2",
        title: "Second ticket",
        summary: "Bob summary",
        body: "<p>Bob full body</p>",
        performance: "Needs improvement",
        member: bob,
        course_title: null,
      }),
    ];
    render(<AdminReportsPage />);

    fireEvent.change(screen.getByLabelText("Filter by performance"), {
      target: { value: "Needs improvement" },
    });
    expect(screen.getByText("Bob Byaruhanga")).toBeInTheDocument();
    expect(screen.queryByText("Alice Achieng")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter by performance"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Search report tickets"), {
      target: { value: "alice" },
    });
    expect(screen.getByText("Alice Achieng")).toBeInTheDocument();
    expect(screen.queryByText("Bob Byaruhanga")).not.toBeInTheDocument();
  });

  it("opens the ticket as a conversation that starts with the report itself", () => {
    fixture.reports = [report({})];
    render(<AdminReportsPage />);

    const room = openTicket("Alice Achieng");
    expect(within(room).getByText("Alice full body")).toBeInTheDocument();
    expect(within(room).getByText("Alice summary")).toBeInTheDocument();
    expect(within(room).getByText("Very good")).toBeInTheDocument();
    expect(within(room).getByLabelText("Reply to the member")).toBeInTheDocument();

    fireEvent.click(within(room).getByLabelText("Edit this report ticket"));
    expect(screen.getByText("Edit report ticket")).toBeInTheDocument();
    expect(screen.getByLabelText("Member")).toHaveValue("u1");
  });

  it("asks before deleting a ticket, then removes it", async () => {
    fixture.reports = [report({})];
    render(<AdminReportsPage />);

    const room = openTicket("Alice Achieng");
    fireEvent.click(within(room).getByLabelText("Delete this report ticket"));
    expect(screen.getByText("Delete this report?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete report" }));
    await waitFor(() => expect(fixture.remove).toHaveBeenCalledWith("r1"));
  });

  it("sends the administrator's answer into the ticket conversation", async () => {
    fixture.reports = [report({})];
    render(<AdminReportsPage />);
    // The composer answers as the signed-in administrator once the session resolves.
    await act(async () => {
      await Promise.resolve();
    });

    const room = openTicket("Alice Achieng");
    fireEvent.change(within(room).getByLabelText("Reply to the member"), {
      target: { value: "Keep going, Alice." },
    });
    fireEvent.click(within(room).getByLabelText("Send message"));

    await waitFor(() =>
      expect(fixture.insert).toHaveBeenCalledWith({
        report_id: "r1",
        author_id: "admin-1",
        author_role: "admin",
        body: "Keep going, Alice.",
        reply_to_id: null,
      }),
    );
  });
});
