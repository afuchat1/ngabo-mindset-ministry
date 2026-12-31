import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { LifeBuoy, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { createTeamMemberTicket, getTeamMemberActivity, getTeamMembers, type DirectoryMember } from '@/lib/member-management.functions';
import { SearchableSelect } from '@/components/searchable-select';

export function MemberSupportButton({ member }: { member: DirectoryMember }) {
  const [open, setOpen] = useState(false);
  return <><Button size="sm" variant="outline" onClick={() => setOpen(true)}><LifeBuoy size={14} />Support</Button><MemberTicketDialog member={member} open={open} onOpenChange={setOpen} /></>;
}

export function MemberTicketDialog({ member, open, onOpenChange }: { member: DirectoryMember; open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useServerFn(createTeamMemberTicket);
  const client = useQueryClient();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'support' | 'report' | 'group'>('support');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await create({ data: { user_id: member.user_id, subject, message, ticket_type: type } });
      setReceipt(`Ticket #${String(result.ticket_number).padStart(6, '0')} created. ${result.email.sent ? 'Email sent.' : 'Available in the member inbox; email could not be sent.'}`);
      setSubject(''); setMessage('');
      await Promise.all([client.invalidateQueries({ queryKey: ['member-platform'] }), client.invalidateQueries({ queryKey: ['support-team'] }), client.invalidateQueries({ queryKey: ['team-member-activity', member.user_id] }), client.invalidateQueries({ queryKey: ['member-inbox'] })]);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create ticket.'); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy) { onOpenChange(value); setReceipt(''); setError(''); } }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Support · {member.first_name} {member.last_name}</DialogTitle><DialogDescription>{member.email}</DialogDescription></DialogHeader>{receipt ? <><p role="status" className="text-sm">{receipt}</p><Button onClick={() => onOpenChange(false)}>Done</Button></> : <form onSubmit={submit} className="grid gap-4"><div className="grid gap-2"><Label htmlFor="team-ticket-type">Ticket type</Label><SearchableSelect id="team-ticket-type" ariaLabel="Ticket type" placeholder="Support ticket" searchPlaceholder="Search ticket types" className="mp-select" value={type} onChange={value => setType(value as typeof type)} options={[{ value: "support", label: "Support ticket" }, { value: "report", label: "Report ticket" }, { value: "group", label: "Group ticket" }]} /></div><div className="grid gap-2"><Label htmlFor="team-ticket-subject">Subject</Label><Input id="team-ticket-subject" required maxLength={160} value={subject} onChange={e => setSubject(e.target.value)} /></div><div className="grid gap-2"><Label htmlFor="team-ticket-message">Message</Label><Textarea id="team-ticket-message" required maxLength={5000} rows={5} value={message} onChange={e => setMessage(e.target.value)} /></div>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button disabled={busy || !subject.trim() || !message.trim()}><Send size={14} />{busy ? 'Creating…' : 'Create ticket'}</Button></form>}</DialogContent></Dialog>;
}

export function MemberAccountActivity({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0);
  const load = useServerFn(getTeamMemberActivity);
  const query = useQuery({ queryKey: ['team-member-activity', userId, offset], queryFn: () => load({ data: { user_id: userId, offset } }) });
  if (query.isPending) return <p role="status" className="py-4 text-sm text-muted-foreground">Loading account activity…</p>;
  if (query.isError) return <div role="alert"><p>Account activity could not be loaded.</p><Button variant="outline" size="sm" onClick={() => void query.refetch()}>Try again</Button></div>;
  const maxCount = Math.max(0, ...query.data.sections.map(section => section.count));
  return <section aria-label="Account activity" className="mt-5 border-t pt-4"><h3 className="mb-3 font-bold">Account activity</h3><div className="divide-y">{query.data.sections.map(section => <details key={section.key} className="py-3"><summary className="cursor-pointer text-sm font-semibold"><span>{section.label}</span><span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground" aria-label={`${section.count} ${section.label.toLowerCase()}`}>{section.count}</span></summary>{section.items.length ? <ul className="mt-3 divide-y pl-3">{section.items.map(item => <li key={item.id} className="py-2 text-sm"><strong className="block break-words">{item.title}</strong><p className="mt-1 break-words text-muted-foreground">{item.detail}</p>{item.messages?.map(message => <article key={message.id} className="my-2 rounded border bg-muted p-3"><span className="text-xs font-semibold">{message.sender_role === 'member' ? 'Member' : 'NGABO team'} · {new Date(message.created_at).toLocaleString()}</span><p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p></article>)}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{section.count ? 'No records on this page.' : 'No records yet.'}</p>}</details>)}</div>{maxCount > 50 && <div className="mt-4 flex items-center justify-between gap-2"><Button size="sm" variant="outline" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</Button><span className="text-xs text-muted-foreground">Page {offset / 50 + 1}</span><Button size="sm" variant="outline" disabled={offset + 50 >= maxCount} onClick={() => setOffset(offset + 50)}>Next</Button></div>}</section>;
}

export function TeamMemberDirectory() {
  const load = useServerFn(getTeamMembers);
  const query = useQuery({ queryKey: ['support-team', 'members'], queryFn: () => load() });
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<DirectoryMember | null>(null);
  return <section className="mp-admin-panel mb-6"><h2 className="mb-4 text-xl font-bold">Members</h2><Input aria-label="Search members" placeholder="Search name or email" value={search} onChange={e => setSearch(e.target.value)} />{query.isPending ? <p className="py-4">Loading members…</p> : query.isError ? <div role="alert"><p>Could not load members.</p><Button variant="outline" onClick={() => void query.refetch()}>Try again</Button></div> : <div className="mt-4 max-h-96 divide-y overflow-y-auto">{query.data?.filter(member => `${member.first_name} ${member.last_name} ${member.email}`.toLowerCase().includes(search.toLowerCase())).map(member => <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0 flex-1"><strong className="block break-words">{member.first_name} {member.last_name}</strong><span className="block break-all text-sm text-muted-foreground">{member.email}</span></div><div className="flex flex-col items-start gap-2"><span className="text-xs font-semibold capitalize">{member.approval_status}</span><MemberSupportButton member={member} /></div><Button size="sm" variant="outline" onClick={() => setActive(member)}>View details</Button></div>)}</div>}<Dialog open={!!active} onOpenChange={open => { if (!open) setActive(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">{active && <><DialogHeader><DialogTitle>{active.first_name} {active.last_name}</DialogTitle><DialogDescription>{active.email}</DialogDescription></DialogHeader><MemberSupportButton member={active} /><MemberAccountActivity key={active.user_id} userId={active.user_id} /></>}</DialogContent></Dialog></section>;
}