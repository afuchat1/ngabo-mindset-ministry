import { beforeEach, describe, expect, it, vi } from "vitest";

// Every attachment type must reach AfuCloud; the private bucket is only for
// files uploaded before AfuCloud hosted them.
const api = vi.hoisted(() => ({
  upload: vi.fn(),
  createSignedUrl: vi.fn(),
  uploadFile: vi.fn(),
}));

vi.mock("@/lib/afucloud", async () => {
  const actual = await vi.importActual<typeof import("@/lib/afucloud")>("@/lib/afucloud");
  return { ...actual, uploadFileToAfuCloud: api.uploadFile };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({ upload: api.upload, createSignedUrl: api.createSignedUrl }) },
  },
}));

import {
  createPendingAttachment,
  uploadChatAttachment,
} from "@/components/member-platform/chat-attachments";

const scope = { kind: "group", id: "group-1" } as const;
const hostedUrl = "https://cdn.afuchat.com/cloud/images/photo.jpg";

beforeEach(() => {
  api.uploadFile.mockReset().mockResolvedValue(hostedUrl);
  api.upload.mockReset().mockResolvedValue({ error: null });
});

describe("chat attachment uploads", () => {
  it("sends images to AfuCloud and keeps the URL it returns", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "photo.jpg", { type: "image/jpeg" });
    const attachment = await uploadChatAttachment(file, scope);

    expect(api.uploadFile).toHaveBeenCalledWith(file);
    expect(api.upload).not.toHaveBeenCalled();
    expect(attachment.path).toBe(hostedUrl);
    expect(attachment.mime).toBe("image/jpeg");
  });

  it("sends documents to AfuCloud instead of the private bucket", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "report.pdf", { type: "application/pdf" });
    const attachment = await uploadChatAttachment(file, scope);

    expect(api.uploadFile).toHaveBeenCalledWith(file);
    expect(api.upload).not.toHaveBeenCalled();
    expect(attachment.path).toBe(hostedUrl);
    expect(attachment.name).toBe("report.pdf");
    expect(attachment.mime).toBe("application/pdf");
  });

  it("sends videos to AfuCloud for every member", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
    const attachment = await uploadChatAttachment(file, scope);

    expect(api.uploadFile).toHaveBeenCalledWith(file);
    expect(api.upload).not.toHaveBeenCalled();
    expect(attachment).toEqual({
      path: hostedUrl,
      name: "teaching.mp4",
      mime: "video/mp4",
      size: 3,
    });
  });

  it("reports a cloud refusal instead of falling back to the bucket", async () => {
    api.uploadFile.mockRejectedValue(new Error("AfuCloud could not accept this file."));
    const file = new File([new Uint8Array([1, 2, 3])], "report.pdf", { type: "application/pdf" });

    await expect(uploadChatAttachment(file, scope)).rejects.toThrow(
      "AfuCloud could not accept this file.",
    );
    expect(api.upload).not.toHaveBeenCalled();
  });

  it("rejects an empty file before asking AfuCloud", async () => {
    const file = new File([], "empty.pdf", { type: "application/pdf" });

    await expect(uploadChatAttachment(file, scope)).rejects.toThrow("That file is empty.");
    expect(api.uploadFile).not.toHaveBeenCalled();
  });

  it("passes upload progress through while the file is sent", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "photo.jpg", { type: "image/jpeg" });
    const onProgress = vi.fn();

    await uploadChatAttachment(file, scope, onProgress);

    expect(api.uploadFile).toHaveBeenCalledWith(file, onProgress);
  });

  it("keeps a chosen file local until it is uploaded", () => {
    const file = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
    const pending = createPendingAttachment(file);

    expect(pending.file).toBe(file);
    expect(pending.name).toBe("teaching.mp4");
    expect(pending.size).toBe(3);
    expect(api.uploadFile).not.toHaveBeenCalled();
  });
});
