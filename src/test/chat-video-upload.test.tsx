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
});

afterEach(cleanup);

it("uploads a member's video straight to AfuCloud", async () => {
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
        path: "https://cdn.afuchat.com/cloud/images/photo.jpg",
        mime: "video/mp4",
        name: "teaching.mp4",
      }),
    ),
  );
  expect(api.uploadFile).toHaveBeenCalledWith(video);
  expect(api.upload).not.toHaveBeenCalled();
});

it("shows the cloud error when a video cannot be uploaded", async () => {
  api.uploadFile.mockRejectedValue(new Error("AfuCloud could not accept this file."));
  const onChange = vi.fn();
  render(
    <AttachmentPicker scope={{ kind: "report", id: "r1" }} value={null} onChange={onChange} />,
  );

  const video = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Attach a file", { selector: "input" }), {
    target: { files: [video] },
  });

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "AfuCloud could not accept this file.",
  );
  expect(onChange).not.toHaveBeenCalled();
  expect(api.upload).not.toHaveBeenCalled();
});

it("still attaches a picture to a report ticket", async () => {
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
      expect.objectContaining({ path: "https://cdn.afuchat.com/cloud/images/photo.jpg" }),
    ),
  );
  expect(api.uploadFile).toHaveBeenCalledWith(photo);
});
