import { array, enum as zEnum, number, object, string } from 'zod';

export const eventIcons = ['mountain', 'palm', 'store', 'calendar', 'radio', 'users', 'church', 'book', 'heart', 'mic'] as const;
export const eventSchema = object({
  id: string().uuid().optional(),
  title: string().trim().min(1).max(120),
  schedule_text: string().trim().max(180),
  icon: zEnum(eventIcons),
  destination_url: string().url().refine(value => /^https?:\/\//i.test(value), 'Use an HTTP or HTTPS link'),
  starts_at: string().datetime(),
  ends_at: string().datetime(),
  occurrence_starts_at: string().datetime().nullable().optional(),
  occurrence_ends_at: string().datetime().nullable().optional(),
  event_timezone: string().default('Africa/Kampala'),
  recurrence: zEnum(['none', 'daily', 'weekly', 'monthly', 'yearly', 'custom']).default('none'),
  recurrence_interval: number().int().min(1).max(365).default(1),
  recurrence_days: array(number().int().min(0).max(6)).default([]),
  recurrence_until: string().date().nullable().optional(),
  publication_status: zEnum(['draft', 'published', 'paused', 'cancelled']).default('published'),
}).refine(value => Date.parse(value.ends_at) > Date.parse(value.starts_at), { message: 'End must be after start', path: ['ends_at'] })
  .refine(value => value.recurrence === 'none' || Boolean(value.occurrence_starts_at && value.occurrence_ends_at && Date.parse(value.occurrence_ends_at) > Date.parse(value.occurrence_starts_at)), { message: 'Recurring events need a valid occurrence start and end.', path: ['occurrence_ends_at'] })
  .refine(value => value.recurrence !== 'custom' || value.recurrence_days.length > 0, { message: 'Choose at least one weekday for a custom recurrence.', path: ['recurrence_days'] });

export type EventRecord = {
  id: string; title: string; schedule_text: string; icon: string; destination_url: string | null;
  starts_at: string | null; ends_at: string | null; occurrence_starts_at?: string | null; occurrence_ends_at?: string | null;
  event_timezone?: string; recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
  recurrence_interval?: number; recurrence_days?: number[]; recurrence_until?: string | null;
  publication_status?: 'draft' | 'published' | 'paused' | 'cancelled';
};
// Only an event an administrator explicitly published may reach the website;
// a missing, draft, paused or cancelled status is never shown.
export function isPublishedEvent(event: Pick<EventRecord, 'publication_status'>) {
  return event.publication_status === 'published';
}
export function isEventActive(event: EventRecord, now = Date.now()) {
  return Boolean(event.destination_url && event.starts_at && event.ends_at && Date.parse(event.starts_at) <= now && now < Date.parse(event.ends_at));
}
export function eventDisplayState(events: EventRecord[], now = Date.now()) {
  const active = events.filter(event => isEventActive(event, now));
  return { active, visible: active.length > 0, scrollable: active.length > 3 };
}
export function assertAdmin(allowed: boolean | null) {
  if (allowed !== true) throw new Error('Administrator access required');
}

export function kampalaTimestamp(date: Date, time: string) {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return new Date(`${day}T${time}:00+03:00`).toISOString();
}