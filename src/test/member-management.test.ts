import { describe, expect, it } from 'vitest';
import { canManageMemberSupport, teamTicketSchema } from '@/lib/member-management';

describe('member support permissions', () => {
  it('allows administrators to create tickets for members', () => expect(canManageMemberSupport(['admin'])).toBe(true));
  it('allows staff to create tickets for members', () => expect(canManageMemberSupport(['staff'])).toBe(true));
  it('allows support to create tickets for members', () => expect(canManageMemberSupport(['support'])).toBe(true));
  it('does not allow ordinary members to manage another account', () => expect(canManageMemberSupport(['user'])).toBe(false));
  it('does not allow users without a team role', () => expect(canManageMemberSupport([])).toBe(false));
  it('requires a target member and first message without a pre-existing ticket', () => {
    const ticket = { user_id: '97aabf18-691f-4fe3-ad95-4706fe604729', subject: 'Welcome', message: 'How can we help?', ticket_type: 'support' };
    expect(teamTicketSchema.parse(ticket)).toEqual(ticket);
    expect(teamTicketSchema.safeParse({ ...ticket, message: ' ' }).success).toBe(false);
    expect(teamTicketSchema.safeParse({ ...ticket, user_id: '' }).success).toBe(false);
  });
  it('accepts support, report and group ticket categories only', () => {
    const ticket = { user_id: '97aabf18-691f-4fe3-ad95-4706fe604729', subject: 'Welcome', message: 'How can we help?' };
    for (const ticket_type of ['support', 'report', 'group']) expect(teamTicketSchema.safeParse({ ...ticket, ticket_type }).success).toBe(true);
    expect(teamTicketSchema.safeParse({ ...ticket, ticket_type: 'admin' }).success).toBe(false);
  });
});