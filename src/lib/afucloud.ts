import { confirmImageUpload, createImageUploadUrl } from './afucloud.functions';

// Uploads go to AfuCloud in three steps: ask the server for a temporary upload
// URL, send the file straight to AfuCloud, then confirm it and keep the URL it
// returns. Only the tiny JSON steps touch our server, so the API key stays there.

/** Images live on AfuCloud and are read from their own public URL. */
export function isHostedFileUrl(value?: string | null) {
  return Boolean(value && /^https?:\/\//i.test(value));
}

export async function uploadImageToAfuCloud(file: File): Promise<string> {
  const contentType = file.type || 'image/jpeg';
  const ticket = await createImageUploadUrl({
    data: { filename: file.name || 'image.jpg', contentType, name: file.name || 'Image' },
  });

  const put = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': contentType },
  });
  if (!put.ok) throw new Error('Could not upload this image.');

  const { url } = await confirmImageUpload({
    data: { imageId: ticket.imageId, key: ticket.key, size: file.size },
  });
  return url;
}
