import { afterEach, expect, it, vi } from 'vitest';
import { sendPlatformEmail } from '@/lib/platform-email';

function emailClient() {
  return { functions: { invoke: vi.fn().mockResolvedValue({ data: { sent: true }, error: null }) } };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('sends through Resend from the app runtime when the key is configured', async () => {
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('RESEND_FROM_EMAIL', 'updates@ngabomma.org');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => '' });
  vi.stubGlobal('fetch', fetchMock);
  const supabase = emailClient();

  const result = await sendPlatformEmail(supabase, {
    to: 'member@example.com',
    subject: 'Your NGABO account is approved',
    message: 'Hello Amina,\n\nYour member account has been approved.',
  });

  expect(result).toEqual({ sent: true });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://api.resend.com/emails');
  expect(init.headers.Authorization).toBe('Bearer test-key');
  const body = JSON.parse(init.body);
  expect(body).toMatchObject({ from: 'updates@ngabomma.org', to: 'member@example.com', subject: 'Your NGABO account is approved' });
  expect(body.text).toContain('approved');
  expect(supabase.functions.invoke).not.toHaveBeenCalled();
});

it('falls back to the Supabase email function when the runtime has no Resend key', async () => {
  vi.stubEnv('RESEND_API_KEY', '');
  vi.stubEnv('RESEND_FROM_EMAIL', '');
  const supabase = emailClient();

  const result = await sendPlatformEmail(supabase, { to: 'member@example.com', subject: 'Update', message: 'Body' });

  expect(result).toEqual({ sent: true });
  expect(supabase.functions.invoke).toHaveBeenCalledWith('platform-email', {
    body: { kind: 'member', to: 'member@example.com', subject: 'Update', message: 'Body' },
  });
});

it('reports a rejected provider response without throwing', async () => {
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('RESEND_FROM_EMAIL', 'updates@ngabomma.org');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 422, text: async () => 'invalid from' }));

  const result = await sendPlatformEmail(emailClient(), { to: 'member@example.com', subject: 'Update', message: 'Body' });

  expect(result).toEqual({ sent: false, reason: 'provider_rejected' });
});

it('skips delivery when the member has no email address', async () => {
  const supabase = emailClient();

  const result = await sendPlatformEmail(supabase, { to: '', subject: 'Update', message: 'Body' });

  expect(result).toEqual({ sent: false, reason: 'recipient_not_found' });
  expect(supabase.functions.invoke).not.toHaveBeenCalled();
});
