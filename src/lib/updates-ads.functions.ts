import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getSupabaseServerConfig } from '@/integrations/supabase/server-config';
import type { Database } from '@/integrations/supabase/types';
import { assertAdmin } from './events';
import { updateAdSchema, type UpdateAd } from './updates-ads';

export const listUpdateAds = createServerFn({ method: 'GET' }).handler(async () => {
  const { url, publishableKey: key } = getSupabaseServerConfig();
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    } },
  });
  const posts: UpdateAd[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await client.from('updates_ads').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 999);
    if (result.error) return { posts: [], unavailable: true };
    posts.push(...result.data);
    if (result.data.length < 1000) break;
  }
  return { posts, unavailable: false };
});
export const adminListUpdateAds = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  assertAdmin(role.error ? false : role.data);
  const posts: UpdateAd[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await context.supabase.from('updates_ads').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 999);
    if (result.error) throw new Error('Could not load updates and ads.');
    posts.push(...result.data);
    if (result.data.length < 1000) break;
  }
  return posts;
});
export const saveUpdateAd = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => updateAdSchema.parse(input)).handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    assertAdmin(role.error ? false : role.data);
    const { id, ...values } = data;
    const result = id ? await context.supabase.from('updates_ads').update(values).eq('id', id).select('id').single() : await context.supabase.from('updates_ads').insert(values).select('id').single();
    if (result.error) throw new Error('Could not save the update. Please try again.');
    return result.data;
  });
export const deleteUpdateAd = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    assertAdmin(role.error ? false : role.data);
    const result = await context.supabase.from('updates_ads').delete().eq('id', data.id).select('id').single();
    if (result.error) throw new Error('Could not remove the update.');
    return { success: true };
  });
