import { useEffect, useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { eventDisplayState, isPublishedEvent, type EventRecord } from '@/lib/events';
import { EventIcon } from './event-icon';

export const activeEventsOptions = queryOptions({ queryKey: ['public-events'], queryFn: async () => { const { data, error } = await (supabase as any).rpc('get_public_events'); if (error) throw error; return ((data ?? []) as EventRecord[]).filter(isPublishedEvent); }, refetchInterval: 15000, staleTime: 0 });
export function EventsCard() {
  const { data, isError } = useQuery(activeEventsOptions);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 1000);
    window.addEventListener('focus', update);
    return () => { clearInterval(timer); window.removeEventListener('focus', update); };
  }, []);
  if (isError) return <aside role="status" aria-label="Events temporarily unavailable" className="mt-8 w-full max-w-2xl rounded-lg border border-primary/25 bg-card px-5 py-4 text-left text-sm text-muted-foreground">Event announcements are temporarily unavailable.</aside>;
  if (!data) return null;
  const { active, visible, scrollable } = eventDisplayState(data, now);
  if (!visible) return null;
  return <aside aria-label="Ngabo's events" className="mt-8 w-full max-w-2xl overflow-hidden rounded-lg border border-primary/25 bg-card text-left shadow-sm">
    <h2 className="border-b bg-muted px-4 py-3 text-base font-extrabold text-primary sm:px-5 sm:py-4 sm:text-lg">Ngabo's events!</h2>
    <div tabIndex={scrollable ? 0 : undefined} aria-label={scrollable ? 'Scroll events' : undefined} className={`divide-y ${scrollable ? 'max-h-72 overflow-y-auto overscroll-contain' : ''}`}>
      {active.map(event => <a key={event.id} href={event.destination_url ?? undefined} target="_blank" rel="noopener noreferrer" className="flex min-h-24 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:gap-4 sm:px-5">
        <EventIcon name={event.icon} className="size-6 shrink-0 text-primary sm:size-7" />
        <div className="min-w-0 flex-1"><p className="font-bold leading-snug break-words">{event.title}</p><p className="text-xs leading-snug break-words text-muted-foreground">{event.schedule_text}</p><span className="text-xs font-semibold text-primary">Read more</span></div>
        <ArrowUpRight className="size-4 shrink-0 text-primary" />
      </a>)}
    </div>
  </aside>;
}