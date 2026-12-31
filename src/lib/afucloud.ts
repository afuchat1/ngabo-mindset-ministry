import { confirmFileUpload, createFileUploadUrl } from './afucloud.functions';

// Uploads go to AfuCloud in three steps: ask the server for a temporary upload
// URL, send the file straight to AfuCloud, then confirm it and keep the URL it
// returns. Only the tiny JSON steps touch our server, so the API key stays there.

/** Files hosted on AfuCloud are read from their own public URL. */
export function isHostedFileUrl(value?: string | null) {
  return Boolean(value && /^https?:\/\//i.test(value));
}

export async function uploadFileToAfuCloud(file: File): Promise<string> {
  const contentType = file.type || 'application/octet-stream';
  const name = file.name || 'file';
  const ticket = await createFileUploadUrl({
    data: { filename: name, contentType, name },
  });

  const put = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': contentType },
  });
  if (!put.ok) throw new Error('Could not upload this file.');

  const { url } = await confirmFileUpload({
    data: { imageId: ticket.imageId, key: ticket.key, size: file.size },
  });
  return url;
}

/** Kept for callers that only upload pictures. */
export const uploadImageToAfuCloud = uploadFileToAfuCloud;
