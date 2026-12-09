import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { UpdateAd } from '@/lib/updates-ads';
const mocks = vi.hoisted(() => ({ data: { posts: [] as UpdateAd[], unavailable: false }, refetch: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: mocks.data, refetch: mocks.refetch }) }));
vi.mock('@/lib/updates-ads.query', () => ({ updateAdsOptions: {} }));
import { UpdatesAds } from '@/components/updates-ads';
const now = Date.now();
const first: UpdateAd = { id: 'first', title: 'First', description: 'First description', image_url: 'https://example.com/first.jpg', destination_url: 'https://example.com/first', starts_at: new Date(now - 60000).toISOString(), ends_at: new Date(now + 60000).toISOString(), created_at: new Date(now).toISOString(), updated_at: new Date(now).toISOString() };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('shows a single post and retains its selection across refreshed data', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  mocks.data = { posts: [first, { ...first, id: 'second', title: 'Second' }], unavailable: false };
  const view = render(<UpdatesAds />);
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
  expect(screen.getByRole('link', { name: 'Find out more' })).toHaveAttribute('href', 'https://example.com/first');
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  mocks.data = { ...mocks.data, posts: mocks.data.posts.map(post => ({ ...post })) };
  act(() => view.rerender(<UpdatesAds />));
  expect(screen.getByRole('link', { name: 'Find out more' })).toHaveAttribute('href', 'https://example.com/first');
});
it('omits the preview when there are no eligible posts', () => {
  mocks.data = { posts: [{ ...first, ends_at: new Date(now - 1000).toISOString() }], unavailable: false };
  render(<UpdatesAds />);
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});
