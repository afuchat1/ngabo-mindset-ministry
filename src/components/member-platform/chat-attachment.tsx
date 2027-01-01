import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Paperclip, X } from "lucide-react";
import {
  CHAT_ATTACHMENT_ACCEPT,
  createPendingAttachment,
  formatAttachmentSize,
  isImageAttachment,
  isVideoAttachment,
  releasePendingAttachment,
  useChatAttachmentUrl,
  type ChatAttachmentMeta,
  type ChatAttachmentScope,
  type PendingChatAttachment,
} from "./chat-attachments";
import type { FileUploadProgress } from "@/lib/afucloud";

/** Circular progress that fills as bytes are sent, with the share already sent. */
export function UploadProgressRing({ progress }: { progress: FileUploadProgress }) {
  const total = Math.max(progress.total, 1);
  const loaded = Math.min(Math.max(progress.loaded, 0), total);
  const percent = Math.round((loaded / total) * 100);
  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  return (
    <span
      className="chat-upload-ring"
      role="img"
      aria-label={`Uploading ${percent}%`}
    >
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <circle className="chat-upload-ring-track" cx="18" cy="18" r={radius} />
        <circle
          className="chat-upload-ring-fill"
          cx="18"
          cy="18"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - loaded / total)}
        />
      </svg>
      <span className="chat-upload-ring-percent" aria-hidden="true">
        {percent}%
      </span>
    </span>
  );
}

/** How much of the file is left, e.g. "320 KB left". */
export function remainingUploadLabel(progress: FileUploadProgress) {
  const remaining = Math.max(progress.total - progress.loaded, 0);
  const size = formatAttachmentSize(remaining);
  return size ? `${size} left` : "Finishing…";
}

function UploadingAttachment({ attachment }: { attachment: ChatAttachmentMeta }) {
  const progress = attachment.uploading ?? { loaded: 0, total: attachment.attachment_size ?? 0 };
  const label = attachment.attachment_name ?? "Attachment";
  const meta = { mime: attachment.attachment_mime ?? null, name: label };
  const preview =
    attachment.attachment_path?.startsWith("blob:") ? attachment.attachment_path : null;
  return (
    <span className="chat-uploading" role="status" aria-live="polite">
      {preview && isImageAttachment(meta) && (
        <img className="chat-uploading-preview" src={preview} alt="" aria-hidden="true" />
      )}
      {preview && isVideoAttachment(meta) && (
        <video
          className="chat-uploading-preview"
          src={preview}
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
      )}
      <span className="chat-uploading-info">
        <UploadProgressRing progress={progress} />
        <span className="chat-uploading-text">
          <strong>{label}</strong>
          <span>{remainingUploadLabel(progress)}</span>
        </span>
      </span>
    </span>
  );
}

function isPdfAttachment(meta: { mime?: string | null; name?: string | null }) {
  return meta.mime === "application/pdf" || /\.pdf$/i.test(meta.name ?? "");
}

/** Large preview shown inside the app instead of opening a new tab. */
function AttachmentPreview({
  label,
  url,
  meta,
  onClose,
}: {
  label: string;
  url: string | null;
  meta: { mime?: string | null; name?: string | null };
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // The chat room also closes on Escape; only the preview should close here.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const image = isImageAttachment(meta);
  const pdf = isPdfAttachment(meta);

  return (
    <div
      className="chat-preview-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${label}`}
      onClick={onClose}
    >
      <div className="chat-preview-panel" onClick={(event) => event.stopPropagation()}>
        <header className="chat-preview-head">
          <strong>{label}</strong>
          <button type="button" onClick={onClose} aria-label="Close preview">
            <X size={18} />
          </button>
        </header>
        {url && image ? (
          <img className="chat-preview-full-image" src={url} alt={label} />
        ) : url && pdf ? (
          <iframe className="chat-preview-frame" src={url} title={label} />
        ) : (
          <div className="chat-preview-fallback">
            <FileText size={28} />
            <span>{label}</span>
            {url && (
              <a className="chat-preview-download" href={url} download={label}>
                <Download size={15} />
                Download
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Renders the file carried by a chat message: images inline, other files as a download chip. */
export function MessageAttachment({ attachment }: { attachment: ChatAttachmentMeta }) {
  const path = attachment.attachment_path;
  const { data: url, isError } = useChatAttachmentUrl(path);
  const [previewOpen, setPreviewOpen] = useState(false);
  if (attachment.uploading) return <UploadingAttachment attachment={attachment} />;
  if (!path) return null;
  const label = attachment.attachment_name ?? "Attachment";
  const meta: { mime?: string | null; name?: string | null } = {
    mime: attachment.attachment_mime ?? null,
    name: label,
  };

  if (isImageAttachment(meta)) {
    return (
      <>
        <button
          type="button"
          className="chat-attachment-image"
          onClick={() => setPreviewOpen(true)}
          aria-label={`Preview image ${label}`}
        >
          {url ? (
            <img src={url} alt={label} loading="lazy" />
          ) : (
            <span className="chat-attachment-loading">
              {isError ? <FileText size={16} /> : <Loader2 size={16} className="animate-spin" />}
            </span>
          )}
        </button>
        {previewOpen && (
          <AttachmentPreview label={label} url={url ?? null} meta={meta} onClose={() => setPreviewOpen(false)} />
        )}
      </>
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
    <>
      <button
        type="button"
        className="chat-attachment-file"
        onClick={() => setPreviewOpen(true)}
        aria-label={`Preview file ${label}`}
      >
        <FileText size={18} />
        <span className="chat-attachment-file-text">
          <strong>{label}</strong>
          <span>
            {isError ? "Could not open this file" : formatAttachmentSize(attachment.attachment_size)}
          </span>
        </span>
      </button>
      {previewOpen && (
        <AttachmentPreview label={label} url={url ?? null} meta={meta} onClose={() => setPreviewOpen(false)} />
      )}
    </>
  );
}

/**
 * Paperclip control for a chat composer. The file is only previewed here; it
 * uploads when the message is sent, so an abandoned pick never reaches the cloud.
 */
export function AttachmentPicker({
  value,
  onChange,
  disabled = false,
}: {
  scope?: ChatAttachmentScope | undefined;
  value: PendingChatAttachment | null;
  onChange: (attachment: PendingChatAttachment | null) => void;
  disabled?: boolean | undefined;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const current = useRef(value);
  current.current = value;

  // Free the local preview when the chip is removed or the composer closes.
  useEffect(
    () => () => {
      releasePendingAttachment(current.current);
    },
    [],
  );

  function pick(file?: File | null) {
    if (!file) return;
    setError("");
    if (!file.size) {
      setError("That file is empty.");
      return;
    }
    releasePendingAttachment(value);
    onChange(createPendingAttachment(file));
    if (inputRef.current) inputRef.current.value = "";
  }

  function clear() {
    setError("");
    releasePendingAttachment(value);
    onChange(null);
  }

  const meta = value ? { mime: value.mime, name: value.name } : null;

  return (
    <div className="chat-attach">
      <input
        ref={inputRef}
        type="file"
        accept={CHAT_ATTACHMENT_ACCEPT}
        className="sr-only"
        aria-label="Attach a file"
        disabled={disabled}
        onChange={(event) => pick(event.target.files?.[0])}
      />
      <button
        type="button"
        className="chat-attach-button"
        aria-label="Attach a file"
        title="Attach a file or a video"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Paperclip size={18} />
      </button>

      {value && meta && (
        <span className="chat-attach-chip">
          {value.previewUrl && isImageAttachment(meta) ? (
            <img
              src={value.previewUrl}
              alt=""
              className="chat-attach-chip-thumb"
              aria-hidden="true"
            />
          ) : value.previewUrl && isVideoAttachment(meta) ? (
            <video
              src={value.previewUrl}
              className="chat-attach-chip-thumb"
              muted
              playsInline
              preload="metadata"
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
            disabled={disabled}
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
    </div>
  );
}
