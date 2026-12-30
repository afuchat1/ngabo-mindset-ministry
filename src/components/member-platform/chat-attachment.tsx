import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import {
  CHAT_ATTACHMENT_ACCEPT,
  VIDEO_UPLOAD_COMING_SOON,
  VIDEO_UPLOAD_UNAVAILABLE,
  formatAttachmentSize,
  isImageAttachment,
  isVideoAttachment,
  uploadChatAttachment,
  useChatAttachmentUrl,
  type ChatAttachment,
  type ChatAttachmentMeta,
  type ChatAttachmentScope,
} from "./chat-attachments";

/** Renders the file carried by a chat message: images inline, other files as a download chip. */
export function MessageAttachment({ attachment }: { attachment: ChatAttachmentMeta }) {
  const path = attachment.attachment_path;
  const { data: url, isError } = useChatAttachmentUrl(path);
  if (!path) return null;
  const label = attachment.attachment_name ?? "Attachment";
  const meta: { mime?: string | null; name?: string | null } = {
    mime: attachment.attachment_mime ?? null,
    name: label,
  };

  if (isImageAttachment(meta)) {
    return (
      <a
        className="chat-attachment-image"
        href={url ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open image ${label}`}
      >
        {url ? (
          <img src={url} alt={label} loading="lazy" />
        ) : (
          <span className="chat-attachment-loading">
            {isError ? <FileText size={16} /> : <Loader2 size={16} className="animate-spin" />}
          </span>
        )}
      </a>
    );
  }

  if (isVideoAttachment(meta)) {
    return (
      <figure className="chat-attachment-video">
        {url ? (
          <video src={url} controls playsInline preload="metadata" aria-label={label} />
        ) : (
          <span className="chat-attachment-loading">
            {isError ? <FileText size={16} /> : <Loader2 size={16} className="animate-spin" />}
          </span>
        )}
        <figcaption>{isError ? "Could not open this video" : label}</figcaption>
      </figure>
    );
  }

  return (
    <a
      className="chat-attachment-file"
      href={url ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      download={label}
    >
      <FileText size={18} />
      <span className="chat-attachment-file-text">
        <strong>{label}</strong>
        <span>
          {isError ? "Could not open this file" : formatAttachmentSize(attachment.attachment_size)}
        </span>
      </span>
    </a>
  );
}

/**
 * Paperclip control for a chat composer. The file uploads as soon as it is chosen,
 * so sending the message only writes the row.
 */
export function AttachmentPicker({
  scope,
  value,
  onChange,
  disabled = false,
  allowVideo = false,
}: {
  scope: ChatAttachmentScope;
  value: ChatAttachment | null;
  onChange: (attachment: ChatAttachment | null) => void;
  disabled?: boolean | undefined;
  /** Administrators may upload videos; members share a link until then. */
  allowVideo?: boolean | undefined;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  // The local preview of the chosen image lives only as long as the chip does.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function pick(file?: File | null) {
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("");
    const objectUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    try {
      const uploaded = await uploadChatAttachment(file, scope, { allowVideo });
      setPreview(objectUrl);
      onChange(uploaded);
    } catch (err) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const message = err instanceof Error ? err.message : "Could not upload this file.";
      // An unavailable video is a notice about the cloud, not a failed upload.
      if (message === VIDEO_UPLOAD_COMING_SOON || message === VIDEO_UPLOAD_UNAVAILABLE) {
        setNotice(message);
      } else setError(message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function clear() {
    setPreview(null);
    setError("");
    setNotice("");
    onChange(null);
  }

  const showsPreview = Boolean(
    value && preview && isImageAttachment({ mime: value.mime, name: value.name }),
  );

  return (
    <div className="chat-attach">
      <input
        ref={inputRef}
        type="file"
        accept={CHAT_ATTACHMENT_ACCEPT}
        className="sr-only"
        aria-label="Attach a file"
        disabled={disabled || busy}
        onChange={(event) => void pick(event.target.files?.[0])}
      />
      <button
        type="button"
        className="chat-attach-button"
        aria-label="Attach a file"
        title={allowVideo ? "Attach a file or a video" : "Attach a file · video upload coming soon"}
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Paperclip size={18} />}
      </button>

      {value && (
        <span className="chat-attach-chip">
          {showsPreview ? (
            <img
              src={preview as string}
              alt=""
              className="chat-attach-chip-thumb"
              aria-hidden="true"
            />
          ) : (
            <FileText size={16} className="chat-attach-chip-icon" aria-hidden="true" />
          )}
          <span className="chat-attach-chip-text">
            <strong>{value.name}</strong>
            <span>{formatAttachmentSize(value.size)}</span>
          </span>
          <button
            type="button"
            className="chat-attach-remove"
            aria-label="Remove attachment"
            onClick={clear}
          >
            <X size={14} />
          </button>
        </span>
      )}

      {error && (
        <span role="alert" className="chat-attach-chip is-error">
          {error}
        </span>
      )}

      {notice && (
        <span role="status" className="chat-attach-chip is-notice">
          {notice}
        </span>
      )}
    </div>
  );
}
