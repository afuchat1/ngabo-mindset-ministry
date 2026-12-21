import { beforeEach, describe, expect, it, vi } from 'vitest';

// The route guards read access through this module; a navigation must never
// wait on the network once the account has been resolved.
const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: api.getSession }, rpc: api.rpc, from: api.from } }));
vi.mock('@/lib/join-notice', () => ({ notifyAdminsOfNewMember: vi.fn() }));

import { clearAccessCache, getAccess } from '@/lib/access';

beforeEach(() => {
  clearAccessCache();
  api.getSession.mockReset();
  api.rpc.mockReset();
  api.getSession.mockResolvedValue({
    data: { session: { user: { id: 'admin-1', email_confirmed_at: '2026-01-01T00:00:00Z' } } },
    error: null,
  });
  api.rpc.mockImplementation((_name: string, args: { _role: string }) =>
    Promise.resolve({ data: args._role === 'admin', error: null }),
  );
});

describe('access cache', () => {
  it('resolves the account once and answers later navigations without the network', async () => {
    const first = await getAccess();
    expect(first.destination).toBe('admin');
    expect(api.getSession).toHaveBeenCalledTimes(1);

    const second = await getAccess();
    expect(second).toBe(first);
    expect(api.getSession).toHaveBeenCalledTimes(1);
    expect(api.rpc).toHaveBeenCalledTimes(3);
  });

  it('serves the cached account immediately and refreshes it in the background', async () => {
    vi.useFakeTimers();
    try {
      const first = await getAccess();
      vi.advanceTimersByTime(31_000);
      // A refresh that never settles must not hold up the navigation.
      api.getSession.mockImplementation(() => new Promise(() => {}));

      const second = await getAccess();
      expect(second).toBe(first);
      expect(api.getSession).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
