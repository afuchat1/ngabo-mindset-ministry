import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn(), email: vi.fn(), rpc: vi.fn() }));

vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validate = (data: unknown) => data;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (input: unknown) => unknown) => (input: { data: unknown; context: unknown }) => fn({ ...input, data: validate(input.data) }) };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/platform-email', () => ({ sendPlatformEmail: mocks.email, sendSupportTeamEmail: vi.fn() }));

import { reviewMemberApproval } from '@/lib/member-platform.functions';

const member = '97aabf18-691f-4fe3-ad95-4706fe604729';

function supabaseClient() {
  const approval = { update: () => approval, eq: () => approval, select: () => approval, single: () => Promise.resolve({ data: { user_id: member, status: 'approved' }, error: null }) };
  const profile = { select: () => profile, eq: () => profile, maybeSingle: () => Promise.resolve({ data: { email: 'amina@example.com', first_name: 'Amina' }, error: null }) };
  return { from: mocks.from, rpc: mocks.rpc, functions: { invoke: vi.fn() }, approval, profile };
}

const context = { userId: 'admin-user' } as { userId: string; supabase: unknown };

afterEach(() => vi.resetAllMocks());

it.each([
  ['approved', 'Your NGABO account is approved'],
  ['rejected', 'Your NGABO account update'],
] as const)('emails the member when an administrator sets the account to %s', async (status, subject) => {
  const client = supabaseClient();
  context.supabase = client;
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.from.mockImplementation((table: string) => (table === 'member_approvals' ? client.approval : client.profile));
  mocks.email.mockResolvedValue({ sent: true });

  const call = reviewMemberApproval as unknown as (input: unknown) => Promise<{ email: { sent: boolean } }>;
  const result = await call({ data: { user_id: member, status }, context });

  expect(result.email).toEqual({ sent: true });
  expect(mocks.email).toHaveBeenCalledOnce();
  expect(mocks.email).toHaveBeenCalledWith(client, expect.objectContaining({ to: 'amina@example.com', subject }));
  expect(mocks.email.mock.calls[0]?.[1].message).toContain('Amina');
});

it('does not email when the member profile has no address', async () => {
  const client = supabaseClient();
  client.profile.maybeSingle = () => Promise.resolve({ data: { email: '', first_name: 'Amina' }, error: null });
  context.supabase = client;
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.from.mockImplementation((table: string) => (table === 'member_approvals' ? client.approval : client.profile));

  const call = reviewMemberApproval as unknown as (input: unknown) => Promise<{ email: { sent: boolean; reason?: string } }>;
  const result = await call({ data: { user_id: member, status: 'approved' }, context });

  expect(result.email).toEqual({ sent: false, reason: 'missing_configuration' });
  expect(mocks.email).not.toHaveBeenCalled();
});
