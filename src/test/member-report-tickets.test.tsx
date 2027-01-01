import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  insert: vi.fn(async () => ({ error: null })),
  previews: { last: {}, all: {} } as Record<string, any>,
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options?: { queryKey?: unknown[] }) => ({
    data: options?.queryKey?.[0] === "report-ticket-previews" ? fixture.previews : undefined,
    isPending: false,
    isError: false,
    error: null,
  }),
  useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: () => Promise.resolve() }),
  queryOptions: (options: unknown) => options,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "member-1" } } }) },
    channel: () => ({ on: () => ({ subscribe: () => undefined }) }),
    removeChannel: () => undefined,
    from: () => ({ insert: fixture.insert }),
  },
}));

import { ReportTicketWorkspace } from "@/components/member-platform/report-ticket-chat";

Element.prototype.scrollIntoView = () => undefined;

const ticket = {
  id: "r1",
  user_id: "member-1",
  course_id: null,
  title: "Foundations report",
  summary: "You finished every lesson.",
  body: "<p>Strong work on the quizzes.</p>",
  performance: "Excellent",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
  course_title: "Foundations",
};

afterEach(() => {
  cleanup();
  fixture.insert.mockClear();
  fixture.previews = { last: {}, all: {} };
});

it("shows the member their report tickets as conversations", () => {
  render(<ReportTicketWorkspace viewer="member" tickets={[ticket]} />);

  expect(screen.getByText("Foundations report")).toBeInTheDocument();
  expect(screen.getByText("You finished every lesson.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Write a report/ })).not.toBeInTheDocument();
});

it("opens the report and lets the member answer the team in the same thread", async () => {
  render(<ReportTicketWorkspace viewer="member" tickets={[ticket]} />);
  await act(async () => {
    await Promise.resolve();
  });

  fireEvent.click(screen.getByText("Foundations report").closest("button")!);
  const room = screen.getByRole("dialog");
  expect(within(room).getByText("Strong work on the quizzes.")).toBeInTheDocument();
  expect(within(room).getByText("Excellent")).toBeInTheDocument();
  // A report ticket is a chat like the others: it carries files too.
  expect(within(room).getByRole("button", { name: "Attach a file" })).toBeInTheDocument();

  fireEvent.change(within(room).getByLabelText("Reply to the NGABO team"), {
    target: { value: "Thank you, team." },
  });
  fireEvent.click(within(room).getByLabelText("Send message"));

  await waitFor(() =>
    expect(fixture.insert).toHaveBeenCalledWith({
      report_id: "r1",
      author_id: "member-1",
      author_role: "member",
      body: "Thank you, team.",
      reply_to_id: null,
    }),
  );
});

it("keeps unread replies counted until the member answers the ticket", async () => {
  const teamReply = {
    id: "reply-1",
    report_id: "r1",
    author_id: "team-1",
    author_role: "admin",
    body: "Please send your quiz score.",
    created_at: "2026-12-20T09:10:00.000Z",
  };
  fixture.previews = { last: { r1: teamReply }, all: { r1: [teamReply] } };
  const { rerender } = render(<ReportTicketWorkspace viewer="member" tickets={[ticket]} />);
  await act(async () => {
    await Promise.resolve();
  });

  const row = () => screen.getByText("Foundations report").closest("button")!;
  expect(within(row()).getByLabelText("1 unread reply")).toBeInTheDocument();

  // Opening the ticket does not clear the count; only replying does.
  fireEvent.click(row());
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Back to conversations"));
  expect(within(row()).getByLabelText("1 unread reply")).toBeInTheDocument();

  // Once the member's own reply is the latest message, the count disappears.
  const myReply = {
    id: "reply-2",
    report_id: "r1",
    author_id: "member-1",
    author_role: "member",
    body: "Sent it.",
    created_at: "2026-12-20T09:20:00.000Z",
  };
  fixture.previews = { last: { r1: myReply }, all: { r1: [myReply, teamReply] } };
  rerender(<ReportTicketWorkspace viewer="member" tickets={[ticket]} />);
  expect(within(row()).queryByLabelText(/unread reply/)).toBeNull();

  // A new team reply after the member's answer counts again.
  const followUp = { ...teamReply, id: "reply-3", created_at: "2026-12-20T09:30:00.000Z" };
  fixture.previews = { last: { r1: followUp }, all: { r1: [followUp, myReply, teamReply] } };
  rerender(<ReportTicketWorkspace viewer="member" tickets={[ticket]} />);
  expect(within(row()).getByLabelText("1 unread reply")).toBeInTheDocument();
});
