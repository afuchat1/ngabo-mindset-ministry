// @ts-nocheck
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Plus, Pencil, Trash2, ArrowLeft, Save, X, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EventIcon } from "@/components/event-icon";
import { SupportFab } from "@/components/member-platform/support-fab";
import { useAdminPlatformData } from "@/components/member-platform/use-platform";
import { adminEventsQuery } from "@/components/member-platform/dashboard-queries";
import { EventDatePicker } from "@/components/event-date-picker";
import { SearchableSelect } from "@/components/searchable-select";
import { supabase } from "@/integrations/supabase/client";
import "@/components/member-platform/workspace.css";
import { eventIcons, eventSchema, isEventActive, kampalaTimestamp, type EventRecord } from "@/lib/events";

function toKampalaDateTimeInput(value: string | null | undefined) {
  if (!value) return "";
  return new Date(Date.parse(value) + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}
function fromKampalaDateTimeInput(value: string) {
  return value ? new Date(`${value}:00+03:00`).toISOString() : null;
}
const weekDays = [{ value: 0, label: "Sun" }, { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" }, { value: 4, label: "Thu" }, { value: 5, label: "Fri" }, { value: 6, label: "Sat" }];

export function AdminEventsPage({ limited = false }: { limited?: boolean }) {
  const client = useQueryClient();
    const navigate = useNavigate();
  const supportData = useAdminPlatformData(!limited);
  const db = supabase as any;
  const events = useQuery(adminEventsQuery);
  const [editing, setEditing] = useState<EventRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(''), [schedule, setSchedule] = useState(''), [url, setUrl] = useState('');
  const [icon, setIcon] = useState<(typeof eventIcons)[number]>('calendar');
  const [start, setStart] = useState<Date>(), [end, setEnd] = useState<Date>();
  const [startTime, setStartTime] = useState('00:00'), [endTime, setEndTime] = useState('23:59');
  const [occurrenceStart, setOccurrenceStart] = useState('');
  const [occurrenceEnd, setOccurrenceEnd] = useState('');
  const [recurrence, setRecurrence] = useState<'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'>('none');
  const [recurrenceInterval, setRecurrenceInterval] = useState('1');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [exceptionDate, setExceptionDate] = useState('');
  const [publicationStatus, setPublicationStatus] = useState<'draft' | 'published' | 'paused' | 'cancelled'>('published');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [deleting, setDeleting] = useState<EventRecord | null>(null);
  const [eventSearch, setEventSearch] = useState('');
  function show(event: EventRecord | null) {
    setEditing(event); setTitle(event?.title ?? ''); setSchedule(event?.schedule_text ?? ''); setUrl(event?.destination_url ?? '');
    setIcon(eventIcons.find(value => value === event?.icon) ?? 'calendar');
    const local = (value: string | null | undefined) => value ? new Date(new Date(value).toLocaleString('en-US', { timeZone: 'Africa/Kampala' })) : undefined;
    const s = local(event?.starts_at), e = local(event?.ends_at);
    setStart(s); setEnd(e);
    const time = (date: Date | undefined, fallback: string) => date ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : fallback;
    setStartTime(time(s, '00:00')); setEndTime(time(e, '23:59'));
    setOccurrenceStart(toKampalaDateTimeInput(event?.occurrence_starts_at));
    setOccurrenceEnd(toKampalaDateTimeInput(event?.occurrence_ends_at));
    setRecurrence(event?.recurrence ?? 'none'); setRecurrenceInterval(String(event?.recurrence_interval ?? 1));
    setRecurrenceDays(event?.recurrence_days ?? []); setRecurrenceUntil(event?.recurrence_until ?? '');
    setPublicationStatus(event?.publication_status ?? 'published');
    setExceptionDate('');
    setError(''); setOpen(true);
  }
  async function refresh() { await client.invalidateQueries({ queryKey: ['admin-events'] }); await client.invalidateQueries({ queryKey: ['public-events'] }); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (!start || !end) { setError('Choose a start and end date.'); return; }
    setBusy(true);
    try { const input = eventSchema.parse({
      id: editing?.id, title, schedule_text: schedule, icon, destination_url: url,
      starts_at: kampalaTimestamp(start, startTime), ends_at: kampalaTimestamp(end, endTime),
      occurrence_starts_at: recurrence === 'none' ? null : fromKampalaDateTimeInput(occurrenceStart),
      occurrence_ends_at: recurrence === 'none' ? null : fromKampalaDateTimeInput(occurrenceEnd),
      event_timezone: 'Africa/Kampala', recurrence, recurrence_interval: Number(recurrenceInterval) || 1,
      recurrence_days: recurrenceDays, recurrence_until: recurrenceUntil || null, publication_status: publicationStatus,
    }); const { id, ...values } = input; const result = id ? await db.from('events').update(values).eq('id', id).select('id').single() : await db.from('events').insert(values).select('id').single(); if (result.error) throw result.error; await refresh(); setOpen(false); toast.success('Event saved'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save event'); }
    finally { setBusy(false); }
  }
  async function cancelOccurrence() {
    if (!editing?.id || !exceptionDate) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error('Your admin session has expired.'); return; }
    setBusy(true);
    try {
      const result = await db.from('event_occurrence_exceptions').upsert({
        event_id: editing.id, occurrence_date: exceptionDate, exception_type: 'cancelled',
        reason: 'Cancelled by administrator', created_by: user.id, updated_at: new Date().toISOString(),
      }, { onConflict: 'event_id,occurrence_date' });
      if (result.error) throw result.error;
      await refresh(); setExceptionDate(''); toast.success('Occurrence cancelled');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not cancel occurrence'); }
    finally { setBusy(false); }
  }
  async function confirmDelete() { if (!deleting) return; setBusy(true); try { const result = await db.from('events').delete().eq('id', deleting.id).select('id').single(); if (result.error) throw result.error; await refresh(); setDeleting(null); toast.success('Event deleted'); } catch { toast.error('Could not delete event'); } finally { setBusy(false); } }
  const rows = events.data ?? [];
  const filteredRows = rows.filter(event => [event.title, event.schedule_text, event.destination_url, event.publication_status, event.recurrence].join(' ').toLowerCase().includes(eventSearch.trim().toLowerCase()));
  return <main className="min-h-screen bg-background mp-admin-events"><section className="mx-auto max-w-5xl px-6 py-10"><Button asChild variant="link" className="mb-6 px-0"><Link to="/"><ArrowLeft />View public website</Link></Button><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-bold uppercase text-primary">MINISTRIES & NETWORK</p><h1 className="mt-2 text-3xl font-extrabold">Events & announcements</h1></div><Button onClick={() => show(null)}><Plus />Create event</Button></div><div className="mt-8 flex flex-wrap gap-8 border-y py-5 text-sm"><span><strong className="text-2xl text-primary">{rows.filter(e => isEventActive(e)).length}</strong> Active</span><span><strong className="text-2xl">{rows.filter(e => e.starts_at && Date.parse(e.starts_at) > Date.now()).length}</strong> Scheduled</span><span><strong className="text-2xl">{rows.filter(e => !e.starts_at).length}</strong> Unscheduled</span></div><div className="mt-7"><Input aria-label="Search events" placeholder="Search event title, schedule, link or status" value={eventSearch} onChange={e => setEventSearch(e.target.value)} /></div>{events.isPending ? <p className="py-12">Loading events…</p> : events.error ? <div role="alert" className="py-12"><p>Could not load events.</p><Button className="mt-3" onClick={() => events.refetch()}>Try again</Button></div> : filteredRows.length === 0 ? <p className="py-12 text-muted-foreground">{eventSearch ? "No events match your search." : "No events yet."}</p> : <div className="divide-y">{filteredRows.map(event => <article key={event.id} className="flex items-start gap-4 py-6"><EventIcon name={event.icon} className="mt-1 size-6 shrink-0 text-primary" /><div className="min-w-0 flex-1"><h2 className="break-words font-bold">{event.title}</h2><p className="mt-1 text-sm text-muted-foreground">{event.schedule_text}</p><p className="mt-2 text-xs font-semibold text-primary">{event.publication_status === 'paused' ? 'Paused' : event.publication_status === 'draft' ? 'Draft' : event.publication_status === 'cancelled' ? 'Cancelled' : isEventActive(event) ? 'Active' : !event.starts_at ? 'Unscheduled' : Date.parse(event.starts_at) > Date.now() ? 'Scheduled' : 'Expired'}</p>{event.starts_at && event.ends_at && <p className="mt-1 text-xs text-muted-foreground">{new Date(event.starts_at).toLocaleString('en-GB', { timeZone: 'Africa/Kampala' })} to {new Date(event.ends_at).toLocaleString('en-GB', { timeZone: 'Africa/Kampala' })} · Kampala</p>}{event.destination_url && <Button asChild variant="link" className="mt-1 h-auto px-0 text-xs"><a href={event.destination_url} target="_blank" rel="noopener noreferrer"><ExternalLink />Destination</a></Button>}</div><div className="flex shrink-0 flex-col gap-1 sm:flex-row"><Button size="icon" variant="ghost" title={`Edit ${event.title}`} aria-label={`Edit ${event.title}`} onClick={() => show(event)}><Pencil /></Button>{!limited && <Button size="icon" variant="ghost" title={`Delete ${event.title}`} aria-label={`Delete ${event.title}`} onClick={() => setDeleting(event)}><Trash2 className="text-destructive" /></Button>}</div></article>)}</div>}</section>
    {!limited && <SupportFab unreadCount={supportData.data?.counts.openTickets ?? 0} onClick={() => void navigate({ to: "/admin/$section", params: { section: 'support' } })} />}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{editing ? 'Edit event' : 'Add event'}</DialogTitle></DialogHeader><form onSubmit={submit} className="space-y-5"><div className="space-y-2"><Label htmlFor="event-title">Event title</Label><Input id="event-title" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="event-schedule">Event date or recurring schedule</Label><Input id="event-schedule" maxLength={180} placeholder="Monday to Friday" value={schedule} onChange={e => setSchedule(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="event-url">Destination link</Label><Input id="event-url" type="url" required placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} /></div><fieldset><legend className="mb-2 text-sm font-medium">Event icon</legend><div className="flex flex-wrap gap-2">{eventIcons.map(value => <Button key={value} type="button" variant={icon === value ? 'default' : 'outline'} size="icon" aria-label={`${value} icon`} aria-pressed={icon === value} title={value} onClick={() => setIcon(value)}><EventIcon name={value} /></Button>)}</div></fieldset><fieldset className="space-y-3"><legend className="text-sm font-medium">Display schedule · Kampala (UTC+3)</legend><div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label>Display start</Label><EventDatePicker label="Choose start date" value={start} onChange={setStart} /><Input type="time" aria-label="Start time" required value={startTime} onChange={e => setStartTime(e.target.value)} /></div><div className="space-y-2"><Label>Display end</Label><EventDatePicker label="Choose end date" value={end} onChange={setEnd} /><Input type="time" aria-label="End time" required value={endTime} onChange={e => setEndTime(e.target.value)} /></div></div></fieldset>{error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}<fieldset className="space-y-3 rounded-md border p-4">
      <legend className="px-1 text-sm font-semibold">Actual event occurrence</legend>
      <p className="text-xs text-muted-foreground">The display window above controls when the homepage announcement appears. These dates describe when the event itself takes place.</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2"><Label htmlFor="event-occurrence-start">Occurrence starts · Kampala</Label><Input id="event-occurrence-start" type="datetime-local" value={occurrenceStart} onChange={e => setOccurrenceStart(e.target.value)} required={recurrence !== 'none'} /></div>
        <div className="space-y-2"><Label htmlFor="event-occurrence-end">Occurrence ends · Kampala</Label><Input id="event-occurrence-end" type="datetime-local" value={occurrenceEnd} onChange={e => setOccurrenceEnd(e.target.value)} required={recurrence !== 'none'} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2"><Label>Repeat</Label><SearchableSelect ariaLabel="Repeat" placeholder="Does not repeat" searchPlaceholder="Search repeat options" className="h-10 rounded-md border bg-background px-3 text-sm" value={recurrence} onChange={value => setRecurrence(value as typeof recurrence)} options={[{ value: "none", label: "Does not repeat" }, { value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly" }, { value: "custom", label: "Custom weekdays" }]} /></div>
        {recurrence !== 'none' && <div className="space-y-2"><Label>Repeat interval</Label><Input type="number" min="1" max="365" value={recurrenceInterval} onChange={e => setRecurrenceInterval(e.target.value)} /></div>}
      </div>
      {(recurrence === 'weekly' || recurrence === 'custom') && <div className="space-y-2"><Label>Repeat on weekdays</Label><div className="flex flex-wrap gap-2">{weekDays.map(day => <Button key={day.value} type="button" size="sm" variant={recurrenceDays.includes(day.value) ? 'default' : 'outline'} aria-pressed={recurrenceDays.includes(day.value)} onClick={() => setRecurrenceDays(current => current.includes(day.value) ? current.filter(value => value !== day.value) : [...current, day.value].sort())}>{day.label}</Button>)}</div><p className="text-xs text-muted-foreground">Leave empty for the same weekday as the first occurrence. Custom recurrence requires at least one weekday.</p></div>}
      {recurrence !== 'none' && <div className="space-y-2"><Label htmlFor="event-recurrence-until">Repeat until (optional)</Label><Input id="event-recurrence-until" type="date" value={recurrenceUntil} min={occurrenceStart.slice(0,10) || undefined} onChange={e => setRecurrenceUntil(e.target.value)} /></div>}{editing && recurrence !== 'none' && <div className="space-y-2 rounded-md border p-4"><Label htmlFor="event-exception-date">Cancel one occurrence</Label><p className="text-xs text-muted-foreground">This skips only the selected date. The recurring schedule remains active.</p><div className="flex flex-wrap gap-2"><Input id="event-exception-date" type="date" value={exceptionDate} onChange={e => setExceptionDate(e.target.value)} /><Button type="button" variant="outline" disabled={busy || !exceptionDate} onClick={() => void cancelOccurrence()}>Cancel this date</Button></div></div>}
      <div className="space-y-2"><Label>Publication</Label><SearchableSelect ariaLabel="Publication" placeholder="Published / scheduled" searchPlaceholder="Search publication options" className="h-10 rounded-md border bg-background px-3 text-sm" value={publicationStatus} onChange={value => setPublicationStatus(value as typeof publicationStatus)} options={[{ value: "draft", label: "Draft" }, { value: "published", label: "Published / scheduled" }, { value: "paused", label: "Paused" }, { value: "cancelled", label: "Cancelled" }]} /></div>
    </fieldset><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}><X />Cancel</Button><Button disabled={busy}><Save />{busy ? 'Saving…' : 'Save event'}</Button></div></form></DialogContent></Dialog>
    {!limited && <Dialog open={Boolean(deleting)} onOpenChange={value => { if (!value) setDeleting(null); }}><DialogContent><DialogHeader><DialogTitle>Delete {deleting?.title}?</DialogTitle></DialogHeader><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={confirmDelete}><Trash2 />Delete event</Button></div></DialogContent></Dialog>}
  </main>;
}
