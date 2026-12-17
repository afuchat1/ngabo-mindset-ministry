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
  reason: 'missing_configuration' | 'provider_rejected' | 'recipient_not_found' | 'queued';
};

// Email credentials stay in Supabase project secrets. Vercel calls this
// authenticated function and never needs a second copy of the Resend key.
export async function sendPlatformEmail(
  supabase: EmailFunctionClient,
  { to, subject, message }: PlatformEmail,
): Promise<EmailDelivery> {
  if (!to) return { sent: false, reason: 'recipient_not_found' };
  try {
    const { data, error } = await supabase.functions.invoke('platform-email', {
      body: { kind: 'member', to, subject, message },
    });
    if (error || data?.sent !== true) {
      // A rejected send is reported to the administrator who triggered it, so this
      // stays a one-line warning instead of an error with a stack trace.
      console.warn(`NGABO member email was not accepted by platform-email (${data?.reason ?? (error instanceof Error ? error.message : 'unknown')})`);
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
      console.warn(`NGABO support email was not accepted by platform-email (${data?.reason ?? (error instanceof Error ? error.message : 'unknown')})`);
      return { sent: false, reason: 'provider_rejected' };
    }
    return { sent: true };
  } catch (error) {
    console.error('NGABO support email invocation failed', error);
    return { sent: false, reason: 'provider_rejected' };
  }
}
