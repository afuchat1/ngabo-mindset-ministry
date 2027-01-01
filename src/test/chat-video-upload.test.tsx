import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  upload: vi.fn(),
  uploadFile: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isPending: false, isError: false }),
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

import { AttachmentPicker } from "@/components/member-platform/chat-attachment";

beforeEach(() => {
  api.upload.mockReset().mockResolvedValue({ error: null });
  api.uploadFile.mockReset().mockResolvedValue("https://cdn.afuchat.com/cloud/images/photo.jpg");
  Object.defineProperty(URL, "createObjectURL", {
    writable: true,
    value: vi.fn(() => "blob:local-preview"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { writable: true, value: vi.fn() });
});

afterEach(cleanup);

it("previews a chosen video locally without uploading it yet", async () => {
  const onChange = vi.fn();
  render(
    <AttachmentPicker scope={{ kind: "report", id: "r1" }} value={null} onChange={onChange} />,
  );

  const video = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Attach a file", { selector: "input" }), {
    target: { files: [video] },
  });

  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        file: video,
        mime: "video/mp4",
        name: "teaching.mp4",
        previewUrl: "blob:local-preview",
      }),
    ),
  );
  expect(api.uploadFile).not.toHaveBeenCalled();
  expect(api.upload).not.toHaveBeenCalled();
});

it("rejects an empty file before anything is attached", async () => {
  const onChange = vi.fn();
  render(
    <AttachmentPicker scope={{ kind: "report", id: "r1" }} value={null} onChange={onChange} />,
  );

  const empty = new File([], "empty.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Attach a file", { selector: "input" }), {
    target: { files: [empty] },
  });

  expect(await screen.findByRole("alert")).toHaveTextContent("That file is empty.");
  expect(onChange).not.toHaveBeenCalled();
  expect(api.uploadFile).not.toHaveBeenCalled();
});

it("still previews a picture for a report ticket without uploading it", async () => {
  const onChange = vi.fn();
  render(
    <AttachmentPicker scope={{ kind: "report", id: "r1" }} value={null} onChange={onChange} />,
  );

  const photo = new File([new Uint8Array([1, 2, 3])], "photo.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Attach a file", { selector: "input" }), {
    target: { files: [photo] },
  });

  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ file: photo, previewUrl: "blob:local-preview" }),
    ),
  );
  expect(api.uploadFile).not.toHaveBeenCalled();
});
