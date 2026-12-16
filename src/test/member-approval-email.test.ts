import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), email: vi.fn() }));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (data: unknown) => data;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validate) => {
        validate = fn;
        return builder;
      },
      handler: (fn: (input: unknown) => unknown) => (input: { data: unknown; context: unknown }) =>
        fn({ ...input, data: validate(input.data) }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/platform-email", async () => ({
  ...(await vi.importActual<typeof import("@/lib/platform-email")>("@/lib/platform-email")),
  sendPlatformEmail: mocks.email,
  sendSupportTeamEmail: vi.fn(),
}));

import { reviewMemberApproval } from "@/lib/member-platform.functions";

const member = "97aabf18-691f-4fe3-ad95-4706fe604729";

type EmailResult = { data: unknown; error: unknown };

function supabaseClient(emailResult: EmailResult = { data: { status: "sent" }, error: null }) {
  const approval = {
    payload: null as Record<string, unknown> | null,
    update: vi.fn((payload: Record<string, unknown>) => {
      approval.payload = payload;
      return approval;
    }),
    eq: vi.fn(() => approval),
    select: vi.fn(() => approval),
    single: vi.fn(() =>
      Promise.resolve({
        data: { user_id: member, status: "approved", rejection_reason: null },
        error: null,
      }),
    ),
  };
  mocks.rpc.mockImplementation((name: string) =>
    name === "has_role"
      ? Promise.resolve({ data: true, error: null })
      : Promise.resolve(emailResult),
  );
  mocks.from.mockImplementation((table: string) =>
    table === "member_approvals" ? approval : approval,
  );
  return { supabase: { from: mocks.from, rpc: mocks.rpc }, approval };
}

const context = { userId: "admin-user" } as { userId: string; supabase: unknown };
const call = reviewMemberApproval as unknown as (input: unknown) => Promise<{
  email: { sent: boolean; reason?: string };
}>;

afterEach(() => vi.resetAllMocks());

it("lets the database trigger send the approval email and reports delivery", async () => {
  const client = supabaseClient();
  context.supabase = client.supabase;

  const result = await call({ data: { user_id: member, status: "approved" }, context });

  expect(client.approval.payload).toEqual({
    status: "approved",
    reviewed_by: "admin-user",
    rejection_reason: null,
  });
  expect(mocks.email).not.toHaveBeenCalled();
  expect(mocks.rpc).toHaveBeenCalledWith("member_approval_email_result", { p_user_id: member });
  expect(result.email).toEqual({ sent: true });
});

it("stores the rejection reason that the decline email carries", async () => {
  const client = supabaseClient();
  context.supabase = client.supabase;

  await call({
    data: {
      user_id: member,
      status: "rejected",
      rejection_reason: "  Incomplete registration details  ",
    },
    context,
  });

  expect(client.approval.payload).toEqual({
    status: "rejected",
    reviewed_by: "admin-user",
    rejection_reason: "Incomplete registration details",
  });
});

it("reports a queued email while the trigger result is still pending", async () => {
  const client = supabaseClient({ data: { status: "queued" }, error: null });
  context.supabase = client.supabase;

  const result = await call({
    data: { user_id: member, status: "rejected", rejection_reason: "Duplicate account" },
    context,
  });

  expect(result.email).toEqual({ sent: false, reason: "queued" });
});

it("reports missing email configuration when the function cannot send", async () => {
  const client = supabaseClient({
    data: { status: "failed", reason: "email_configuration_missing" },
    error: null,
  });
  context.supabase = client.supabase;

  const result = await call({ data: { user_id: member, status: "approved" }, context });

  expect(result.email).toEqual({ sent: false, reason: "missing_configuration" });
});
