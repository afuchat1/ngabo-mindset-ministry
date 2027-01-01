import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  members: {
    data: [] as Array<{
      user_id: string;
      first_name: string;
      last_name: string;
      email: string;
      approval_status: string;
    }>,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  },
  insert: vi.fn(),
  invalidate: vi.fn(),
  loadMembers: vi.fn(),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQuery: (options: { queryKey?: unknown[] }) => {
      if (options?.queryKey?.[0] === "admin-reminder-members") return fixture.members;
      if (options?.queryKey?.[0] === "admin-reminder-deliveries")
        return { data: [], isPending: false, isError: false };
      return { data: [], isPending: false, isError: false, refetch: vi.fn() };
    },
    useQueryClient: () => ({ invalidateQueries: fixture.invalidate }),
  };
});

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => fixture.loadMembers,
  };
});

vi.mock("@/lib/member-management.functions", () => ({
  getTeamMembers: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/components/member-platform/use-platform", () => ({
  useAdminPlatformData: () => ({ data: { counts: { openTickets: 0 } } }),
}));

vi.mock("@/components/member-platform/support-fab", () => ({
  SupportFab: () => null,
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock("@/integrations/supabase/client", () => {
  const chain = {
    insert: (payload: unknown) => {
      fixture.insert(payload);
      return chain;
    },
    update: () => chain,
    delete: () => chain,
    eq: () => chain,
    select: () => chain,
    single: () => Promise.resolve({ data: { id: "reminder-1" }, error: null }),
  };
  return {
    supabase: {
      from: () => chain,
      auth: { getUser: () => Promise.resolve({ data: { user: { id: "admin-1" } } }) },
    },
  };
});

import { AdminRemindersPage } from "@/components/member-platform/admin-reminders-page";

const member = {
  user_id: "member-1",
  first_name: "Amina",
  last_name: "Nakato",
  email: "amina@example.com",
  approval_status: "approved",
};

const secondMember = {
  user_id: "member-2",
  first_name: "Brian",
  last_name: "Okello",
  email: "brian@example.com",
  approval_status: "approved",
};

afterEach(() => {
  cleanup();
  fixture.members = {
    data: [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  };
  vi.clearAllMocks();
});

function openMemberPicker() {
  fireEvent.click(screen.getAllByRole("button", { name: /new reminder/i })[0]!);
  fireEvent.change(screen.getByLabelText("Audience"), { target: { value: "member" } });
}

it("opens a searchable member dropdown and selects a member", () => {
  fixture.members.data = [member, secondMember];
  render(<AdminRemindersPage />);
  openMemberPicker();
  const toggle = screen.getByLabelText("Member");
  expect(toggle).toHaveTextContent("Choose members…");
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Search members")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: /Amina Nakato/ })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: /Brian Okello/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("option", { name: /Amina Nakato/ }));
  expect(screen.getByRole("option", { name: /Amina Nakato/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(
    screen.getByText(/Only Amina Nakato will receive this reminder, along with administrators/),
  ).toBeInTheDocument();
});

it("filters the member dropdown with the search bar", () => {
  fixture.members.data = [member, secondMember];
  render(<AdminRemindersPage />);
  openMemberPicker();
  fireEvent.click(screen.getByLabelText("Member"));
  fireEvent.change(screen.getByLabelText("Search members"), { target: { value: "brian" } });
  expect(screen.queryByRole("option", { name: /Amina Nakato/ })).not.toBeInTheDocument();
  expect(screen.getByRole("option", { name: /Brian Okello/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search members"), { target: { value: "nobody" } });
  expect(screen.getByText("No members match your search.")).toBeInTheDocument();
});

it("allows selecting multiple members", () => {
  fixture.members.data = [member, secondMember];
  render(<AdminRemindersPage />);
  openMemberPicker();
  fireEvent.click(screen.getByLabelText("Member"));
  fireEvent.click(screen.getByRole("option", { name: /Amina Nakato/ }));
  fireEvent.click(screen.getByRole("option", { name: /Brian Okello/ }));
  expect(screen.getByLabelText("Member")).toHaveTextContent("2 members selected");
  expect(
    screen.getByText("2 members will each receive this reminder, along with administrators."),
  ).toBeInTheDocument();
  expect(
    screen.getByText("2 members selected", { selector: ".rem-picker-foot span" }),
  ).toBeInTheDocument();
});

it("creates one reminder per selected member", async () => {
  fixture.members.data = [member, secondMember];
  render(<AdminRemindersPage />);
  openMemberPicker();
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Team retreat" } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  fireEvent.click(screen.getByLabelText("Member"));
  fireEvent.click(screen.getByRole("option", { name: /Amina Nakato/ }));
  fireEvent.click(screen.getByRole("option", { name: /Brian Okello/ }));
  fireEvent.click(screen.getByRole("button", { name: /create reminder/i }));
  await waitFor(() => expect(fixture.insert).toHaveBeenCalledTimes(2));
  const recipients = fixture.insert.mock.calls.map(
    ([payload]) => (payload as { member_user_id: string | null }).member_user_id,
  );
  expect(recipients).toEqual(["member-1", "member-2"]);
});

it("shows a loading picker while members are loading", () => {
  fixture.members.isPending = true;
  render(<AdminRemindersPage />);
  openMemberPicker();
  const select = screen.getByLabelText("Member");
  expect(select).toBeDisabled();
  expect(screen.getByRole("option", { name: "Loading members…" })).toBeInTheDocument();
});

it("shows an error with retry when the member list fails to load", () => {
  fixture.members.isError = true;
  const refetch = vi.fn();
  fixture.members.refetch = refetch;
  render(<AdminRemindersPage />);
  openMemberPicker();
  expect(screen.getByRole("alert")).toHaveTextContent("Could not load the member list.");
  fireEvent.click(screen.getByRole("button", { name: /try again/i }));
  expect(refetch).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: /create reminder/i })).toBeDisabled();
});

it("creates an administrators-only reminder without selecting a member", async () => {
  fixture.members.data = [member];
  render(<AdminRemindersPage />);
  fireEvent.click(screen.getAllByRole("button", { name: /new reminder/i })[0]!);
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Admin briefing" } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  fireEvent.change(screen.getByLabelText("Audience"), { target: { value: "admins" } });
  expect(
    screen.getByText(/Only administrators receive this reminder in their inbox/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /create reminder/i }));
  await waitFor(() => expect(fixture.insert).toHaveBeenCalledTimes(1));
  expect(fixture.insert).toHaveBeenCalledWith(
    expect.objectContaining({
      visibility: "admins",
      member_user_id: null,
      notify_all_members: false,
    }),
  );
});

it("requires a member before saving a member-specific reminder", async () => {
  fixture.members.data = [member];
  render(<AdminRemindersPage />);
  openMemberPicker();
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Amina's birthday" } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  expect(screen.getByRole("button", { name: /create reminder/i })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Member"));
  fireEvent.click(screen.getByRole("option", { name: /Amina Nakato/ }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /create reminder/i })).not.toBeDisabled(),
  );
});
