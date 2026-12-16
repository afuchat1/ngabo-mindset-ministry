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

type EmailResultClient = {
  rpc(name: string, args: { p_user_id: string }): PromiseLike<{ data: unknown; error: unknown }>;
};

function deliveryReason(reason?: string): EmailDelivery {
  if (reason === 'recipient_not_found') return { sent: false, reason: 'recipient_not_found' };
  if (reason === 'email_configuration_missing') return { sent: false, reason: 'missing_configuration' };
  return { sent: false, reason: 'provider_rejected' };
}

// The member_approvals trigger queues the status email, so the administrator
// dashboard reads the delivery answer back from the database instead of sending.
export async function readApprovalEmailResult(
  supabase: EmailResultClient,
  userId: string,
): Promise<EmailDelivery> {
  for (const wait of [0, 400, 800]) {
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    const { data, error } = await supabase.rpc('member_approval_email_result', { p_user_id: userId });
    if (error) {
      console.error('NGABO member approval email result was unavailable', error);
      return { sent: false, reason: 'queued' };
    }
    const result = data as { status?: string; reason?: string } | null;
    if (result?.status === 'sent') return { sent: true };
    if (result?.status === 'failed') return deliveryReason(result.reason);
  }
  return { sent: false, reason: 'queued' };
}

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
