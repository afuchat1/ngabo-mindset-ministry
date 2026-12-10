import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { teamTicketSchema, canManageMemberSupport, type MemberActivity } from './member-management';
import { sendPlatformEmail } from './platform-email';

async function requireTeam(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const roles = await Promise.all((['admin', 'staff', 'support'] as const).map(async role => {
    const { data, error } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: role });
    if (error) throw new Error('Could not verify team access.');
    return data === true ? role : '';
  }));
  if (!canManageMemberSupport(roles)) throw new Error('Team access required.');
}

export type DirectoryMember = { user_id: string; first_name: string; last_name: string; email: string; approval_status: string };

export const getTeamMembers = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireTeam(context);
    const { data, error } = await context.supabase.rpc('team_member_directory');
    if (error) throw new Error('Could not load members.');
    return data as unknown as DirectoryMember[];
  });

export const getTeamMemberActivity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ user_id: z.string().uuid(), offset: z.number().int().min(0).default(0) }).parse(input))
  .handler(async ({ context, data }) => {
    await requireTeam(context);
    const result = await context.supabase.rpc('team_member_activity', { p_user_id: data.user_id, p_offset: data.offset });
    if (result.error) throw new Error('Could not load member activity.');
    return result.data as unknown as MemberActivity;
  });

export const createTeamMemberTicket = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => teamTicketSchema.parse(input))
  .handler(async ({ context, data }) => {
    await requireTeam(context);
    const result = await context.supabase.rpc('team_create_member_ticket', { p_user_id: data.user_id, p_subject: data.subject, p_message: data.message, p_ticket_type: data.ticket_type });
    if (result.error || !result.data) throw new Error('Could not create the ticket. Please try again.');
    const ticket = result.data as unknown as { ticket_id: string; ticket_number: number; email: string; first_name: string };
    const email = await sendPlatformEmail(context.supabase, {
      to: ticket.email,
      subject: `New support ticket · #${String(ticket.ticket_number).padStart(6, '0')}`,
      message: `Hello ${ticket.first_name},\n\nThe NGABO team has opened a ticket for you.\n\n${data.subject}\n\n${data.message}\n\nRead and reply in your member support inbox.`,
    });
    return { ticket_id: ticket.ticket_id, ticket_number: ticket.ticket_number, email };
  });