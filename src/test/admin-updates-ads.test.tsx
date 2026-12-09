import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { UpdateAd } from '@/lib/updates-ads';
const fixture = vi.hoisted(() => ({ posts: [] as UpdateAd[], save: vi.fn(), remove: vi.fn(), invalidate: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: fixture.posts }), useQueryClient: () => ({ invalidateQueries: fixture.invalidate }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/updates-ads.functions', () => ({ adminListUpdateAds: vi.fn(), saveUpdateAd: fixture.save, deleteUpdateAd: fixture.remove }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { AdminUpdatesAds } from '@/components/admin-updates-ads';
afterEach(() => { cleanup(); vi.clearAllMocks(); fixture.posts = []; });
it('saves an update with image, description, destination and Kampala appearance times', async () => {
  fixture.save.mockResolvedValue({ id: 'saved' });
  render(<AdminUpdatesAds />);
  fireEvent.click(screen.getByRole('button', { name: 'Add update or ad' }));
  for (const [label, value] of [ ['Title', 'Latest ministry news'], ['Image URL', 'https://example.com/cover.jpg'], ['Description', 'Community conference highlights.'], ['Find out more URL', 'https://example.com/news'], ['Appears at (Kampala)', '2026-12-08T16:13'], ['Disappears at (Kampala)', '2026-12-09T16:13'] ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Save update' }));
  await waitFor(() => expect(fixture.save).toHaveBeenCalledWith({ data: { title: 'Latest ministry news', image_url: 'https://example.com/cover.jpg', description: 'Community conference highlights.', destination_url: 'https://example.com/news', starts_at: '2026-12-08T13:13:00.000Z', ends_at: '2026-12-09T13:13:00.000Z' } }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
it('does not save an invalid appearance window', async () => {
  render(<AdminUpdatesAds />);
  fireEvent.click(screen.getByRole('button', { name: 'Add update or ad' }));
  for (const [label, value] of [ ['Title', 'News'], ['Image URL', 'https://example.com/cover.jpg'], ['Description', 'News item'], ['Find out more URL', 'https://example.com/news'], ['Appears at (Kampala)', '2026-12-09T16:13'], ['Disappears at (Kampala)', '2026-12-08T16:13'] ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Save update' }));
  await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
  expect(fixture.save).not.toHaveBeenCalled();
});
