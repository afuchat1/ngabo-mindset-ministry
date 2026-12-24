import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

// Images are hosted by AfuCloud (cloud.afuchat.com). The API key is a server
// secret, so the browser only ever sees the short-lived upload URL and the
// finished image URL.
const AFUCLOUD_API = 'https://api.afuchat.com/afucloud/v1';

function afucloudProject() {
  const key = process.env['AFUCLOUD_API_KEY']?.trim();
  const project = process.env['AFUCLOUD_PROJECT_ID']?.trim();
  if (!key || !project) throw new Error('Image uploads are not configured yet.');
  return { key, project, auth: { Authorization: `Bearer ${key}` } };
}

async function afucloudRequest<T>(path: string, body: unknown): Promise<T> {
  const { project, auth } = afucloudProject();
  const response = await fetch(`${AFUCLOUD_API}/projects/${project}${path}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('AfuCloud could not accept this image.');
  return (await response.json()) as T;
}

/** Step 1: ask AfuCloud for a temporary URL the browser can upload to. */
export const createImageUploadUrl = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        filename: z.string().min(1).max(160),
        contentType: z.string().min(1).max(120),
        name: z.string().min(1).max(160),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ticket = await afucloudRequest<{ uploadUrl?: string; imageId?: string; key?: string }>(
      '/images/upload-url',
      { filename: data.filename, contentType: data.contentType, name: data.name },
    );
    if (!ticket.uploadUrl || !ticket.imageId || !ticket.key) {
      throw new Error('AfuCloud could not accept this image.');
    }
    return { uploadUrl: ticket.uploadUrl, imageId: ticket.imageId, key: ticket.key };
  });

/** Step 3: confirm the upload so AfuCloud returns the delivery URL. */
export const confirmImageUpload = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        imageId: z.string().min(1).max(200),
        key: z.string().min(1).max(500),
        size: z.number().int().positive().max(10 * 1024 * 1024),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const image = await afucloudRequest<{ url?: string }>('/images/confirm-upload', {
      imageId: data.imageId,
      key: data.key,
      size: data.size,
    });
    if (!image.url) throw new Error('AfuCloud could not accept this image.');
    return { url: image.url };
  });
