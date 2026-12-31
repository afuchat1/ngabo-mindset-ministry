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
    insert: () => chain,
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
  fireEvent.click(screen.getAllByRole("button", { name: /new reminder/i })[0]);
  fireEvent.change(screen.getByLabelText("Audience"), { target: { value: "member" } });
}

it("lists members in a native picker when choosing a specific member", () => {
  fixture.members.data = [member];
  render(<AdminRemindersPage />);
  openMemberPicker();
  const select = screen.getByLabelText("Member");
  expect(select).toHaveDisplayValue("Choose a member…");
  expect(screen.getByRole("option", { name: /Amina Nakato/ })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: "member-1" } });
  expect(select).toHaveValue("member-1");
  expect(screen.getByText(/Only Amina Nakato will receive this reminder/)).toBeInTheDocument();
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

it("requires a member before saving a member-specific reminder", async () => {
  fixture.members.data = [member];
  render(<AdminRemindersPage />);
  openMemberPicker();
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Amina's birthday" } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  fireEvent.change(screen.getByLabelText("Member"), { target: { value: "member-1" } });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /create reminder/i })).not.toBeDisabled(),
  );
});
