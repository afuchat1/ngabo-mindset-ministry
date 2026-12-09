import { describe, expect, it } from 'vitest';
import { chooseUpdateAd, isUpdateAdActive, updateAdSchema, updateAdTimestamp, updateAdLocalTime, type UpdateAd } from '@/lib/updates-ads';
const values = { title: 'Community update', description: 'Our latest ministry update.', image_url: 'https://example.com/cover.jpg', destination_url: 'https://example.com/news', starts_at: '2026-12-08T13:00:00.000Z', ends_at: '2026-12-08T14:00:00.000Z' };
const post: UpdateAd = { ...values, id: '67c5e221-b054-4289-8f08-6d6f053f5b7d', created_at: values.starts_at, updated_at: values.starts_at };
describe('Updates & Ads rules', () => {
  it('appears at the scheduled start time, not before', () => {
    expect(isUpdateAdActive(post, Date.parse('2026-12-08T12:59:59Z'))).toBe(false);
    expect(isUpdateAdActive(post, Date.parse('2026-12-08T13:00:00Z'))).toBe(true);
  });
  it('disappears at the scheduled end time', () => {
    expect(isUpdateAdActive(post, Date.parse('2026-12-08T13:59:59Z'))).toBe(true);
    expect(isUpdateAdActive(post, Date.parse('2026-12-08T14:00:00Z'))).toBe(false);
  });
  it('selects exactly one random active post from multiple posts', () => {
    const second = { ...post, id: 'a706d027-4f78-4c50-9b49-e0b4a42b9248' };
    const future = { ...post, id: 'future', starts_at: '2026-12-09T13:00:00Z', ends_at: '2026-12-09T14:00:00Z' };
    const now = Date.parse('2026-12-08T13:30:00Z');
    expect(chooseUpdateAd([future, post, second], now, () => 0)?.id).toBe(post.id);
    expect(chooseUpdateAd([future, post, second], now, () => 0.99)?.id).toBe(second.id);
  });
  it('has no preview when no scheduled posts are active', () => {
    expect(chooseUpdateAd([post], Date.parse('2026-12-08T14:00:00Z'))).toBeNull();
    expect(chooseUpdateAd([])).toBeNull();
  });
  it('rejects reversed appearance windows', () => {
    expect(updateAdSchema.safeParse({ ...values, ends_at: values.starts_at }).success).toBe(false);
    expect(updateAdSchema.safeParse(values).success).toBe(true);
  });
  it('allows safe HTTPS image and destination links only', () => {
    expect(updateAdSchema.safeParse({ ...values, destination_url: 'javascript:alert(1)' }).success).toBe(false);
    expect(updateAdSchema.safeParse({ ...values, image_url: 'https://user:secret@example.com/image.jpg' }).success).toBe(false);
  });
  it('stores Kampala schedule times as UTC and restores them for editing', () => {
    expect(updateAdTimestamp('2026-12-08T16:13')).toBe('2026-12-08T13:13:00.000Z');
    expect(updateAdLocalTime('2026-12-08T13:13:00.000Z')).toBe('2026-12-08T16:13');
  });
});
