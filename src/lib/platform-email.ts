type PlatformEmail = { to: string; subject: string; message: string };
type EmailFunctionClient = {
  functions: {
    invoke(name: string, options: { body: Record<string, string> }): Promise<{
      data: { sent?: boolean; reason?: string } | null;
      error: unknown;
    }>;
  };
};

export type EmailDelivery = { sent: true } | {
  sent: false;
  reason: 'missing_configuration' | 'provider_rejected' | 'recipient_not_found';
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEmailHtml(subject: string, message: string) {
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#f7f4ed;font-family:Arial,Helvetica,sans-serif;color:#28231f;-webkit-text-size-adjust:100%;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e9e2d8;border-radius:12px;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #eee9e2;font-size:18px;line-height:1.2;font-weight:800;letter-spacing:1.2px;">NGABO <span style="color:#c85b36;">(MMA)</span></td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;font-weight:700;">${safeSubject}</h1>
          <p style="margin:0;font-size:15px;line-height:1.7;color:#5f5851;">${safeMessage}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

// Sends from the app's own server runtime through Resend when RESEND_API_KEY is
// configured, so account updates reach the member without waiting on the
// Supabase edge function. Returns null when this runtime has no Resend setup.
async function sendDirectEmail({ to, subject, message }: PlatformEmail): Promise<EmailDelivery | null> {
  const apiKey = process.env['RESEND_API_KEY'];
  const from = process.env['RESEND_FROM_EMAIL'];
  if (!apiKey || !from) return null;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text: message, html: renderEmailHtml(subject, message) }),
    });
    if (!response.ok) {
      console.error('NGABO email was rejected by Resend', response.status, await response.text());
      return { sent: false, reason: 'provider_rejected' };
    }
    return { sent: true };
  } catch (error) {
    console.error('NGABO Resend request failed', error);
    return { sent: false, reason: 'provider_rejected' };
  }
}

// Email credentials stay in Supabase project secrets. Vercel calls this
// authenticated function and never needs a second copy of the Resend key.
export async function sendPlatformEmail(
  supabase: EmailFunctionClient,
  { to, subject, message }: PlatformEmail,
): Promise<EmailDelivery> {
  if (!to) return { sent: false, reason: 'recipient_not_found' };
  const direct = await sendDirectEmail({ to, subject, message });
  if (direct) return direct;
  try {
    const { data, error } = await supabase.functions.invoke('platform-email', {
      body: { kind: 'member', to, subject, message },
    });
    if (error || data?.sent !== true) {
      console.error('NGABO member email was not accepted by platform-email', error ?? data?.reason);
      return { sent: false, reason: 'provider_rejected' };
    }
    return { sent: true };
  } catch (error) {
    console.error('NGABO member email invocation failed', error);
    return { sent: false, reason: 'provider_rejected' };
  }
}

export async function sendSupportTeamEmail(
  supabase: EmailFunctionClient,
  ticketId: string,
  subject: string,
  message: string,
): Promise<EmailDelivery> {
  try {
    const { data, error } = await supabase.functions.invoke('platform-email', {
      body: { kind: 'support', ticket_id: ticketId, subject, message },
    });
    if (error || data?.sent !== true) {
      console.error('NGABO support email was not accepted by platform-email', error ?? data?.reason);
      return { sent: false, reason: 'provider_rejected' };
    }
    return { sent: true };
  } catch (error) {
    console.error('NGABO support email invocation failed', error);
    return { sent: false, reason: 'provider_rejected' };
  }
}
