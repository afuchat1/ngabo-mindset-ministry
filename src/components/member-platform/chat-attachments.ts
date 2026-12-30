import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isHostedFileUrl, uploadImageToAfuCloud } from "@/lib/afucloud";
import { parseLetterShareToken } from "@/lib/letter-shares";
import { parseCourseShareToken } from "@/lib/course-shares";
import { videoMessageLabel } from "@/lib/video-links";

export const CHAT_ATTACHMENT_BUCKET = "chat-attachments";
export const MAX_CHAT_ATTACHMENT_BYTES = 10 * 1024 * 1024;

// Video upload is coming soon: the hosted cloud that takes chat pictures does
// not accept videos yet, so a video is shared as a link for now. Turn this on
// once the cloud takes them — a video then uploads exactly like a picture.
export const CHAT_VIDEO_UPLOAD_ENABLED = false;
export const VIDEO_UPLOAD_COMING_SOON =
  "Video upload is coming soon. Paste a YouTube, Vimeo or video link to share a video today.";

// Mirrors the bucket's allowed types, so the picker never offers a file storage rejects.
export const CHAT_ATTACHMENT_ACCEPT =
  "image/*,video/*,application/pdf,text/plain,.doc,.docx,.xls,.xlsx,.zip";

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

// Storage folders follow the bucket policies: group/<id>, support/<ticket id>,
// report/<report id>, draft/<user id>.
export function chatAttachmentFolder(scope: ChatAttachmentScope) {
  if (scope.kind === "group") return `group/${scope.id}`;
  if (scope.kind === "ticket") return `support/${scope.id}`;
  if (scope.kind === "report") return `report/${scope.id}`;
  return `draft/${scope.id}`;
}

function safeFileName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80);
  return cleaned || "file";
}

export async function uploadChatAttachment(
  file: File,
  scope: ChatAttachmentScope,
): Promise<ChatAttachment> {
  if (isVideoAttachment({ mime: file.type, name: file.name })) {
    if (!CHAT_VIDEO_UPLOAD_ENABLED) throw new Error(VIDEO_UPLOAD_COMING_SOON);
    // Same hosted cloud as pictures, once it accepts videos.
    const url = await uploadImageToAfuCloud(file);
    return {
      path: url,
      name: file.name.slice(0, 160),
      mime: file.type || "video/mp4",
      size: file.size,
    };
  }
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) throw new Error("Files must be 10 MB or smaller.");
  if (!file.size) throw new Error("That file is empty.");

  // Images are hosted by AfuCloud and referenced by their public URL; other
  // files stay in the private bucket under a conversation-scoped path.
  if (isImageAttachment({ mime: file.type, name: file.name })) {
    const url = await uploadImageToAfuCloud(file);
    return {
      path: url,
      name: file.name.slice(0, 160),
      mime: file.type || "application/octet-stream",
      size: file.size,
    };
  }

  const path = `${chatAttachmentFolder(scope)}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await supabase.storage.from(CHAT_ATTACHMENT_BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return {
    path,
    name: file.name.slice(0, 160),
    mime: file.type || "application/octet-stream",
    size: file.size,
  };
}

// Hosted images already carry their public URL; bucket files are private, so
// each view asks for a short-lived link.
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
