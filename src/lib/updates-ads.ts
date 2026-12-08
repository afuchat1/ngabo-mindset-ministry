import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';

export type UpdateAd = Tables<'updates_ads'>;
const safeLink = z.string().trim().max(2048).url().refine(value => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
}, 'Use an HTTPS link without embedded credentials.');
export const updateAdSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(2000),
  image_url: safeLink,
  destination_url: safeLink,
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
}).refine(value => Date.parse(value.ends_at) > Date.parse(value.starts_at), { message: 'End time must be after start time.', path: ['ends_at'] });
export function isUpdateAdActive(post: Pick<UpdateAd, 'starts_at' | 'ends_at'>, now = Date.now()) {
  return Date.parse(post.starts_at) <= now && now < Date.parse(post.ends_at);
}
export function chooseUpdateAd(posts: UpdateAd[], now = Date.now(), random = Math.random): UpdateAd | null {
  const active = posts.filter(post => isUpdateAdActive(post, now));
  return active[Math.min(active.length - 1, Math.floor(random() * active.length))] ?? null;
}
export function updateAdTimestamp(value: string) {
  return new Date(`${value}:00+03:00`).toISOString();
}
export function updateAdLocalTime(value: string) {
  return new Date(Date.parse(value) + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}
