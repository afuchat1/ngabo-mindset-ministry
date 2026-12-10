import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ create: vi.fn(), invalidate: vi.fn(), activity: { sections: [{ key: 'support', label: 'Support tickets', count: 51, items: [{ id: 'ticket', title: '#000042 · Welcome', detail: 'awaiting_member', messages: [{ id: 'message', sender_role: 'staff', body: 'We can help you', created_at: '2026-12-10T12:00:00Z' }] }] }, { key: 'courses', label: 'Courses', count: 0, items: [] }] } }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: mocks.activity, isPending: false, isError: false }), useQueryClient: () => ({ invalidateQueries: mocks.invalidate }) }));
vi.mock('@/lib/member-management.functions', () => ({ createTeamMemberTicket: mocks.create, getTeamMemberActivity: vi.fn(), getTeamMembers: vi.fn() }));
import { MemberTicketDialog, MemberAccountActivity } from '@/components/member-platform/member-account-activity';
const member = { user_id: '97aabf18-691f-4fe3-ad95-4706fe604729', first_name: 'Amina', last_name: 'Nabirye', email: 'amina@example.com', approval_status: 'approved' };
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('opens a ticket for the selected member and reads back its reference', async () => {
  mocks.create.mockResolvedValue({ ticket_id: 'ticket', ticket_number: 42, email: { sent: true } });
  render(<MemberTicketDialog member={member} open onOpenChange={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Welcome' } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'We can help you' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create ticket' }));
  await waitFor(() => expect(mocks.create).toHaveBeenCalledWith({ data: { user_id: member.user_id, subject: 'Welcome', message: 'We can help you', ticket_type: 'support' } }));
  expect(await screen.findByRole('status')).toHaveTextContent('Ticket #000042 created. Email sent.');
});
it('shows full counts, the member ticket conversation and paging controls', () => {
  render(<MemberAccountActivity userId={member.user_id} />);
  expect(screen.getByLabelText('51 support tickets')).toHaveTextContent('51');
  expect(screen.getByLabelText('0 courses')).toHaveTextContent('0');
  expect(screen.getByText('We can help you')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
});