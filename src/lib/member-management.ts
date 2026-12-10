import { z } from 'zod';

export const teamTicketSchema = z.object({
  user_id: z.string().uuid(),
  subject: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(5000),
  ticket_type: z.enum(['support', 'report', 'group']),
});

export function canManageMemberSupport(roles: readonly string[]) {
  return roles.some(role => ['admin', 'staff', 'support'].includes(role));
}

export type ActivityItem = { id: string; title: string; detail: string; messages?: Array<{ id: string; sender_role: string; body: string; created_at: string }> };
export type ActivitySection = { key: string; label: string; count: number; items: ActivityItem[] };
export type MemberActivity = { sections: ActivitySection[] };