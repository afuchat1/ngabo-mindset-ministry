import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isHostedFileUrl, uploadFileToAfuCloud } from "@/lib/afucloud";
import { parseLetterShareToken } from "@/lib/letter-shares";
import { parseCourseShareToken } from "@/lib/course-shares";
import { videoMessageLabel } from "@/lib/video-links";

export const CHAT_ATTACHMENT_BUCKET = "chat-attachments";
export const MAX_CHAT_ATTACHMENT_BYTES = 10 * 1024 * 1024;

// AfuCloud hosts every attachment type (pictures, videos, documents), so the
// picker offers any file the browser can choose.
export const CHAT_ATTACHMENT_ACCEPT = "*/*";

export type ChatAttachment = {
  path: string;
  name: string;
  mime: string;
  size: number;
};

export type ChatAttachmentMeta = {
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size?: number | null;
};

export type ChatAttachmentScope =
  | { kind: "group"; id: string }
  | { kind: "ticket"; id: string }
  | { kind: "report"; id: string }
  | { kind: "draft"; id: string };

export function isImageAttachment(attachment: { mime?: string | null; name?: string | null }) {
  if (attachment.mime?.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|avif|heic|heif|bmp)$/i.test(attachment.name ?? "");
}

export function isVideoAttachment(attachment: { mime?: string | null; name?: string | null }) {
  if (attachment.mime?.startsWith("video/")) return true;
  return /\.(mp4|m4v|webm|ogv|mov|avi|mkv)$/i.test(attachment.name ?? "");
}

/** List preview for a message that may carry only a file. */
export function chatPreviewText(body?: string | null, attachmentName?: string | null) {
  if (parseLetterShareToken(body)) return "📄 Shared letter";
  if (parseCourseShareToken(body)) return "📚 Shared course";
  const text = body?.trim();
  if (text) return videoMessageLabel(text) ?? text;
  return attachmentName ? `📎 ${attachmentName}` : "";
}

export function formatAttachmentSize(bytes?: number | null) {
  if (!bytes || bytes < 1) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function uploadChatAttachment(
  file: File,
  _scope?: ChatAttachmentScope,
): Promise<ChatAttachment> {
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) throw new Error("Files must be 10 MB or smaller.");
  if (!file.size) throw new Error("That file is empty.");

  // Every attachment goes straight to AfuCloud and is referenced by the public
  // URL it returns.
  const url = await uploadFileToAfuCloud(file);
  return {
    path: url,
    name: file.name.slice(0, 160),
    mime: file.type || "application/octet-stream",
    size: file.size,
  };
}

// Files hosted on AfuCloud already carry their public URL; older bucket files
// are private, so each view asks for a short-lived link.
export function useChatAttachmentUrl(path?: string | null) {
  return useQuery({
    queryKey: ["chat-attachment-url", path],
    enabled: Boolean(path),
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      if (isHostedFileUrl(path)) return path as string;
      const { data, error } = await supabase.storage
        .from(CHAT_ATTACHMENT_BUCKET)
        .createSignedUrl(path as string, 60 * 60);
      if (error || !data?.signedUrl) throw error ?? new Error("Could not open this file.");
      return data.signedUrl;
    },
  });
}
