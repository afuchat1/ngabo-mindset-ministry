import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { sendNewMemberNotice } from './platform-email';

/**
 * Emails the team inbox when a member joins. `claim_member_join_notification()`
 * records the notice for the signed-in member, so signing in again from another
 * device stays silent; a failed send releases the claim so the next visit retries.
 */
export const notifyTeamOfNewMember = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claim = await context.supabase.rpc('claim_member_join_notification');
    if (claim.error || claim.data !== true) return { notified: false };

    const { data: profile } = await context.supabase
      .from('member_profiles')
      .select('first_name,last_name,email')
      .eq('user_id', context.userId)
      .maybeSingle();

    const claims = context.claims as { email?: string } | undefined;
    const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() || 'NGABO member';
    const delivery = await sendNewMemberNotice({
      name,
      email: profile?.email ?? claims?.email ?? '',
    });

    if (!delivery.sent) {
      await context.supabase.rpc('release_member_join_notification');
    }
    return { notified: delivery.sent };
  });
