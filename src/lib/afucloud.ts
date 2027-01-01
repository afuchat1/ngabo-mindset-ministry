import { confirmFileUpload, createFileUploadUrl } from './afucloud.functions';

// Uploads go to AfuCloud in three steps: ask the server for a temporary upload
// URL, send the file straight to AfuCloud, then confirm it and keep the URL it
// returns. Only the tiny JSON steps touch our server, so the API key stays there.

/** Bytes sent so far out of the file's total size. */
export type FileUploadProgress = { loaded: number; total: number };
export type FileUploadProgressHandler = (progress: FileUploadProgress) => void;

/** Files hosted on AfuCloud are read from their own public URL. */
export function isHostedFileUrl(value?: string | null) {
  return Boolean(value && /^https?:\/\//i.test(value));
}

// XHR rather than fetch so the bubble can show how much of the file is left.
function putFile(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress?: FileUploadProgressHandler,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.({ loaded: event.loaded, total: event.total });
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.({ loaded: file.size, total: file.size });
        resolve();
      } else {
        reject(new Error('Could not upload this file.'));
      }
    };
    xhr.onerror = () => reject(new Error('Could not upload this file.'));
    xhr.send(file);
  });
}

export async function uploadFileToAfuCloud(
  file: File,
  onProgress?: FileUploadProgressHandler,
): Promise<string> {
  const contentType = file.type || 'application/octet-stream';
  const name = file.name || 'file';
  const ticket = await createFileUploadUrl({
    data: { filename: name, contentType, name },
  });

  await putFile(ticket.uploadUrl, file, contentType, onProgress);

  const { url } = await confirmFileUpload({
    data: { imageId: ticket.imageId, key: ticket.key, size: file.size },
  });
  return url;
}

/** Kept for callers that only upload pictures. */
export const uploadImageToAfuCloud = uploadFileToAfuCloud;
