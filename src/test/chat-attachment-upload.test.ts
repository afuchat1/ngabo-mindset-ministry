import { beforeEach, describe, expect, it, vi } from "vitest";

// Images must reach AfuCloud; other files keep going to the private bucket.
const api = vi.hoisted(() => ({
  uploadImage: vi.fn(),
  upload: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock("@/lib/afucloud", async () => {
  const actual = await vi.importActual<typeof import("@/lib/afucloud")>("@/lib/afucloud");
  return { ...actual, uploadImageToAfuCloud: api.uploadImage };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({ upload: api.upload, createSignedUrl: api.createSignedUrl }) },
  },
}));

import { uploadChatAttachment } from "@/components/member-platform/chat-attachments";

const scope = { kind: "group", id: "group-1" } as const;

beforeEach(() => {
  api.uploadImage.mockReset().mockResolvedValue("https://cdn.afuchat.com/cloud/images/photo.jpg");
  api.upload.mockReset().mockResolvedValue({ error: null });
});

describe("chat attachment uploads", () => {
  it("sends images to AfuCloud and keeps the URL it returns", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "photo.jpg", { type: "image/jpeg" });
    const attachment = await uploadChatAttachment(file, scope);

    expect(api.uploadImage).toHaveBeenCalledWith(file);
    expect(api.upload).not.toHaveBeenCalled();
    expect(attachment.path).toBe("https://cdn.afuchat.com/cloud/images/photo.jpg");
    expect(attachment.mime).toBe("image/jpeg");
  });

  it("keeps documents in the private bucket under the conversation folder", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "report.pdf", { type: "application/pdf" });
    const attachment = await uploadChatAttachment(file, scope);

    expect(api.uploadImage).not.toHaveBeenCalled();
    expect(api.upload).toHaveBeenCalled();
    expect(attachment.path.startsWith("group/group-1/")).toBe(true);
    expect(attachment.path.endsWith("report.pdf")).toBe(true);
  });
});
