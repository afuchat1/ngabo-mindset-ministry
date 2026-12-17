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

type Profile = { email: string | null; first_name: string | null };

function supabaseClient(profile: Profile = { email: "member@example.com", first_name: "Amina" }) {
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
  const memberProfile = {
    select: vi.fn(() => memberProfile),
    eq: vi.fn(() => memberProfile),
    maybeSingle: vi.fn(() => Promise.resolve({ data: profile, error: null })),
  };
  mocks.rpc.mockImplementation(() => Promise.resolve({ data: true, error: null }));
  mocks.from.mockImplementation((table: string) =>
    table === "member_approvals" ? approval : memberProfile,
  );
  return { supabase: { from: mocks.from, rpc: mocks.rpc }, approval };
}

const context = { userId: "admin-user" } as { userId: string; supabase: unknown };
const call = reviewMemberApproval as unknown as (input: unknown) => Promise<{
  email: { sent: boolean; reason?: string };
}>;

afterEach(() => vi.resetAllMocks());

it("sends the approval email from the administrator request", async () => {
  const client = supabaseClient();
  context.supabase = client.supabase;
  mocks.email.mockResolvedValue({ sent: true });

  const result = await call({ data: { user_id: member, status: "approved" }, context });

  expect(client.approval.payload).toEqual({
    status: "approved",
    reviewed_by: "admin-user",
    rejection_reason: null,
  });
  expect(mocks.email).toHaveBeenCalledWith(client.supabase, {
    to: "member@example.com",
    subject: "Your NGABO account is approved",
    message:
      "Hello Amina,\n\nYour email is verified and your NGABO member account has been approved. Sign in to access your dashboard, courses, quizzes, and support.",
  });
  expect(result.email).toEqual({ sent: true });
});

it("includes the rejection reason in the decline email", async () => {
  const client = supabaseClient();
  context.supabase = client.supabase;
  mocks.email.mockResolvedValue({ sent: true });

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
  expect(mocks.email).toHaveBeenCalledWith(client.supabase, {
    to: "member@example.com",
    subject: "Your NGABO account update",
    message:
      "Hello Amina,\n\nYour NGABO member account request was not approved.\n\nReason: Incomplete registration details\n\nPlease contact NGABO support if you need help or more information.",
  });
});

it("skips the email when the member has no address on file", async () => {
  const client = supabaseClient({ email: null, first_name: "Amina" });
  context.supabase = client.supabase;

  const result = await call({ data: { user_id: member, status: "approved" }, context });

  expect(mocks.email).not.toHaveBeenCalled();
  expect(result.email).toEqual({ sent: false, reason: "recipient_not_found" });
});

it("reports missing email configuration when the function cannot send", async () => {
  const client = supabaseClient();
  context.supabase = client.supabase;
  mocks.email.mockResolvedValue({ sent: false, reason: "missing_configuration" });

  const result = await call({ data: { user_id: member, status: "approved" }, context });

  expect(result.email).toEqual({ sent: false, reason: "missing_configuration" });
});
