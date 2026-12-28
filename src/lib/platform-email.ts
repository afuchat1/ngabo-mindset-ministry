import { getRequest } from '@tanstack/react-start/server';
import { getSupabaseServerConfig } from '@/integrations/supabase/server-config';

export type EmailDelivery = { sent: true } | {
  sent: false;
  reason: 'missing_configuration' | 'provider_rejected' | 'recipient_not_found';
};

type PlatformEmail = {
  to: string;
  subject: string;
  message: string;
  // Rich-text messages (certificates, newsletters) also send an HTML body.
  html?: string;
  attachments?: Array<{ filename: string; content: string }>;
};

// Resend's verified sender for ngabomma.org.
const DEFAULT_FROM = 'NGABO (MMA) <updates@ngabomma.org>';
// The team inbox that receives support and new-member notices.
export const PLATFORM_INBOX = 'updates@ngabomma.org';

// Resend credentials are server environment values (RESEND_API_KEY,
// RESEND_FROM_EMAIL). This module is imported by server functions only, so the
// key never reaches the browser bundle.
async function deliver({ to, subject, message, html, attachments }: PlatformEmail): Promise<EmailDelivery> {
  if (!to) return { sent: false, reason: 'recipient_not_found' };
  const apiKey = process.env['RESEND_API_KEY']?.trim();
  if (!apiKey) {
    console.warn('NGABO email was not sent: RESEND_API_KEY is not configured.');
    return { sent: false, reason: 'missing_configuration' };
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env['RESEND_FROM_EMAIL']?.trim() || DEFAULT_FROM,
        to: [to],
        subject,
        text: message,
        ...(html ? { html } : {}),
        ...(attachments?.length ? { attachments } : {}),
      }),
    });
    if (!response.ok) {
      // A rejected send is reported to the administrator who triggered it, so this
      // stays a one-line warning instead of an error with a stack trace.
      console.warn(`NGABO email was rejected by Resend (${response.status})`);
      return { sent: false, reason: 'provider_rejected' };
    }
    return { sent: true };
  } catch (error) {
    console.error('NGABO email request failed', error);
    return { sent: false, reason: 'provider_rejected' };
  }
}

// The client argument is kept so existing call sites stay unchanged; delivery no
// longer goes through the Supabase client.
export async function sendPlatformEmail(
  _client: unknown,
  { to, subject, message, html, attachments }: PlatformEmail,
): Promise<EmailDelivery> {
  return deliver({
    to,
    subject,
    message,
    ...(html ? { html } : {}),
    ...(attachments?.length ? { attachments } : {}),
  });
}

// Support notices reach the administrators and the support team members who can
// answer the ticket, never a member-supplied address. The recipients are
// resolved with the service role inside the platform-email edge function, so the
// addresses never reach the app server or the browser.
export async function sendSupportTeamEmail(
  _client: unknown,
  ticketId: string,
  subject: string,
  message: string,
): Promise<EmailDelivery> {
  const authorization = getRequest()?.headers.get('authorization') ?? '';
  if (!authorization) {
    console.warn('NGABO support notice was not sent: the caller has no session token.');
    return { sent: false, reason: 'missing_configuration' };
  }
  const { url, publishableKey } = getSupabaseServerConfig();
  try {
    const response = await fetch(`${url}/functions/v1/platform-email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: publishableKey,
        authorization,
      },
      body: JSON.stringify({ kind: 'support', ticket_id: ticketId, subject, message }),
    });
    if (!response.ok) {
      console.warn(`NGABO support notice was rejected (${response.status})`);
      return { sent: false, reason: 'provider_rejected' };
    }
    const result = (await response.json().catch(() => ({}))) as { sent?: boolean };
    return result?.sent === true ? { sent: true } : { sent: false, reason: 'provider_rejected' };
  } catch (error) {
    console.error('NGABO support notice request failed', error);
    return { sent: false, reason: 'provider_rejected' };
  }
}

export async function sendNewMemberNotice(member: { name: string; email: string }): Promise<EmailDelivery> {
  return deliver({
    to: PLATFORM_INBOX,
    subject: 'New NGABO member joined',
    message: [
      'A new member has joined the NGABO platform.',
      '',
      `Name: ${member.name}`,
      `Email: ${member.email || 'not provided'}`,
      `Joined: ${new Date().toISOString()}`,
      '',
      'Sign in to the NGABO admin dashboard to review the account.',
    ].join('\n'),
  });
}
