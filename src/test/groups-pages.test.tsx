import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  groups: [] as Array<Record<string, unknown>>,
  adminGroups: [] as Array<Record<string, unknown>>,
  deleteGroup: vi.fn((..._args: unknown[]) => Promise.resolve({ data: null, error: null })),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string;
    params?: Record<string, string>;
    children: React.ReactNode;
  }) => {
    const href = Object.entries(params ?? {}).reduce(
      (path, [name, value]) => path.replace(`$${name}`, value),
      to,
    );
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
  useNavigate: () => vi.fn(),
}));

// Every surface below reads its rows through a query; the test supplies them.
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options?: { queryKey?: unknown[] }) => {
    const key = options?.queryKey?.[0];
    if (key === "chat-groups" || key === "chat-kit-groups") {
      return { data: fixture.groups, isPending: false, isError: false };
    }
    if (key === "network-groups-admin") {
      return { data: fixture.adminGroups, isPending: false, isError: false };
    }
    if (key === "chat-sender-names") return { data: {}, isPending: false, isError: false };
    return { data: undefined, isPending: false, isError: false };
  },
  useQueryClient: () => ({ invalidateQueries: () => Promise.resolve(), setQueryData: vi.fn() }),
  queryOptions: (options: unknown) => options,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "member-1" } } }) },
    channel: () => ({ on: () => ({ subscribe: () => undefined }) }),
    removeChannel: () => undefined,
    rpc: (...args: unknown[]) => fixture.deleteGroup(...args),
    from: () => ({ select: () => ({ in: () => Promise.resolve({ data: [] }) }) }),
  },
}));

import { ChatList } from "@/components/member-platform/chat";
import { GroupChatWorkspace } from "@/components/member-platform/chat-kit";
import { AdminNetworkGroups } from "@/components/member-platform/network-groups";
import { MemberPicker } from "@/components/member-platform/private-group-picker";

// jsdom does not implement scrolling, which an open conversation does.
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  cleanup();
  fixture.groups = [];
  fixture.adminGroups = [];
  fixture.deleteGroup.mockClear();
});

const joined = {
  id: "g1",
  name: "Prayer circle",
  description: "Daily prayer",
  joined: true,
  last: { body: "See you at six", created_at: "2026-12-30T08:00:00.000Z" },
};
const discover = {
  id: "g2",
  name: "Business forum",
  description: "Owners talk shop",
  joined: false,
};

describe("member groups page", () => {
  it("keeps joined groups apart from the ones still to join", () => {
    fixture.groups = [joined, discover];
    render(<ChatList />);

    expect(screen.getByRole("heading", { name: "Your groups" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Discover groups" })).toBeInTheDocument();

    const open = screen.getByRole("link", { name: /Prayer circle/ });
    expect(open).toHaveAttribute("href", "/dashboard/network/g1");
    expect(within(open).getByText("See you at six")).toBeInTheDocument();

    const join = screen.getByRole("button", { name: "Join group" });
    expect(join).toBeInTheDocument();
    expect(screen.getByText("Owners talk shop")).toBeInTheDocument();
  });

  it("names the search after what it finds", () => {
    fixture.groups = [joined];
    render(<ChatList />);

    expect(screen.getByLabelText("Search groups")).toHaveAttribute("placeholder", "Search groups");
  });
});

describe("group chat workspace", () => {
  it("keeps the search and its action together in one toolbar", () => {
    fixture.groups = [{ id: "g1", name: "Prayer circle", description: "Daily prayer" }];
    render(<GroupChatWorkspace actions={<button type="button">New group</button>} />);

    expect(screen.getByLabelText("Search group chats")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New group" })).toBeInTheDocument();
  });

  it("still offers its action when no group exists yet", () => {
    render(<GroupChatWorkspace actions={<button type="button">New group</button>} />);

    expect(screen.getByRole("button", { name: "New group" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Search group chats")).toBeNull();
    expect(screen.getByText("No active group chats yet.")).toBeInTheDocument();
  });

  it("marks the page while a chat room is open so the support launcher stays hidden", () => {
    fixture.groups = [{ id: "g1", name: "Prayer circle", description: "Daily prayer" }];
    render(<GroupChatWorkspace />);

    expect(document.documentElement.classList.contains("chat-room-open")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Prayer circle/ }));
    expect(document.documentElement.classList.contains("chat-room-open")).toBe(true);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.documentElement.classList.contains("chat-room-open")).toBe(false);
  });
});

describe("admin groups page", () => {
  it("creates a group from one named button instead of a second list", () => {
    fixture.adminGroups = [
      {
        id: "g1",
        name: "Prayer circle",
        description: "Daily prayer",
        is_active: true,
        created_at: "2026-12-01T00:00:00.000Z",
      },
    ];
    fixture.groups = [{ id: "g1", name: "Prayer circle", description: "Daily prayer" }];
    render(<AdminNetworkGroups />);

    expect(screen.queryByText("Manage groups")).toBeNull();
    expect(screen.getAllByText("Prayer circle")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "New group" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("Group name")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create group" })).toBeInTheDocument();
  });

  it("lets an archived group come back", () => {
    fixture.adminGroups = [
      {
        id: "g2",
        name: "Old circle",
        description: "Finished for now",
        is_active: false,
        created_at: "2026-11-01T00:00:00.000Z",
      },
    ];
    render(<AdminNetworkGroups />);

    expect(screen.getByText("Archived groups")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Restore/ })).toBeInTheDocument();
  });

  it("deletes an archived group only after it is confirmed", async () => {
    fixture.adminGroups = [
      {
        id: "g2",
        name: "Old circle",
        description: "Finished for now",
        is_active: false,
        created_at: "2026-11-01T00:00:00.000Z",
      },
    ];
    render(<AdminNetworkGroups />);

    fireEvent.click(screen.getByRole("button", { name: "Delete Old circle" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/delete this group permanently/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Delete group/i }));

    await waitFor(() =>
      expect(fixture.deleteGroup).toHaveBeenCalledWith("admin_delete_network_group", {
        p_group_id: "g2",
      }),
    );
  });
});

describe("member picker", () => {
  it("narrows the people to tick with a search box", () => {
    render(
      <MemberPicker
        members={[
          { user_id: "u1", first_name: "Alice", last_name: "A", email: "alice@example.com" },
          { user_id: "u2", first_name: "Bob", last_name: "B", email: "bob@example.com" },
        ]}
        value={[]}
        onChange={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText("Search members"), { target: { value: "bob" } });

    expect(screen.getByText("Bob B")).toBeInTheDocument();
    expect(screen.queryByText("Alice A")).not.toBeInTheDocument();
  });
});
