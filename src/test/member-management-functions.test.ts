import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), email: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validate = (data: unknown) => data;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (input: unknown) => unknown) => (input: { data: unknown; context: unknown }) => fn({ ...input, data: validate(input.data) }) };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/platform-email', () => ({ sendPlatformEmail: mocks.email }));
import { createTeamMemberTicket, getTeamMemberActivity } from '@/lib/member-management.functions';
const input = { user_id: '97aabf18-691f-4fe3-ad95-4706fe604729', subject: 'Welcome', message: 'We can help you', ticket_type: 'support' };
const context = { supabase: { rpc: mocks.rpc }, userId: 'team-user' };
afterEach(() => vi.resetAllMocks());
it.each(['admin','staff','support'])('creates a member ticket as %s without requiring an existing conversation', async role => {
  mocks.rpc.mockImplementation((name, args) => Promise.resolve(name === 'has_role' ? { data: args._role === role, error: null } : { data: { ticket_id: 'new-ticket', ticket_number: 42, email: 'member@example.com', first_name: 'Amina' }, error: null }));
  mocks.email.mockResolvedValue({ sent: true });
  const call = createTeamMemberTicket as unknown as (input: unknown) => Promise<{ ticket_id: string }>;
  expect((await call({ data: input, context })).ticket_id).toBe('new-ticket');
  expect(mocks.rpc).toHaveBeenCalledWith('team_create_member_ticket', { p_user_id: input.user_id, p_subject: input.subject, p_message: input.message, p_ticket_type: 'support' });
  expect(mocks.email).toHaveBeenCalledOnce();
});
it('rejects ticket creation by an ordinary member before calling the write function', async () => {
  mocks.rpc.mockResolvedValue({ data: false, error: null });
  const call = createTeamMemberTicket as unknown as (input: unknown) => Promise<unknown>;
  await expect(call({ data: input, context })).rejects.toThrow('Team access required');
  expect(mocks.rpc.mock.calls.every(call => call[0] === 'has_role')).toBe(true);
});
it('rejects another member activity lookup without a team role', async () => {
  mocks.rpc.mockResolvedValue({ data: false, error: null });
  const call = getTeamMemberActivity as unknown as (input: unknown) => Promise<unknown>;
  await expect(call({ data: { user_id: input.user_id }, context })).rejects.toThrow('Team access required');
  expect(mocks.rpc.mock.calls.every(call => call[0] === 'has_role')).toBe(true);
});
it('returns exact counts even when activity records are paged', async () => {
  const activity = { sections: [{ key: 'support', label: 'Support tickets', count: 51, items: [{ id: 'ticket', title: 'Welcome', detail: 'open' }] }] };
  mocks.rpc.mockImplementation(name => Promise.resolve({ data: name === 'has_role' ? true : activity, error: null }));
  const call = getTeamMemberActivity as unknown as (input: unknown) => Promise<typeof activity>;
  const result = await call({ data: { user_id: input.user_id, offset: 50 }, context });
  expect(result.sections[0]?.count).toBe(51);
  expect(mocks.rpc).toHaveBeenCalledWith('team_member_activity', { p_user_id: input.user_id, p_offset: 50 });
});