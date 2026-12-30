import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  upload: vi.fn(),
  uploadImage: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isPending: false, isError: false }),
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

import { AttachmentPicker } from "@/components/member-platform/chat-attachment";
import {
  VIDEO_UPLOAD_COMING_SOON,
  VIDEO_UPLOAD_UNAVAILABLE,
} from "@/components/member-platform/chat-attachments";

beforeEach(() => {
  api.upload.mockReset().mockResolvedValue({ error: null });
  api.uploadImage.mockReset().mockResolvedValue("https://cdn.afuchat.com/cloud/images/photo.jpg");
});

afterEach(cleanup);

it("offers video upload as a coming-soon notice instead of uploading", async () => {
  const onChange = vi.fn();
  render(
    <AttachmentPicker scope={{ kind: "report", id: "r1" }} value={null} onChange={onChange} />,
  );

  const input = screen.getByLabelText("Attach a file", { selector: "input" });
  const video = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
  fireEvent.change(input, { target: { files: [video] } });

  expect(await screen.findByRole("status")).toHaveTextContent(VIDEO_UPLOAD_COMING_SOON);
  expect(api.upload).not.toHaveBeenCalled();
  expect(api.uploadImage).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it("lets an administrator attach a video once the cloud takes it", async () => {
  const onChange = vi.fn();
  render(
    <AttachmentPicker
      scope={{ kind: "report", id: "r1" }}
      value={null}
      onChange={onChange}
      allowVideo
    />,
  );

  const video = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Attach a file", { selector: "input" }), {
    target: { files: [video] },
  });

  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ mime: "video/mp4", name: "teaching.mp4" }),
    ),
  );
  expect(api.uploadImage).toHaveBeenCalledWith(video);
});

it("tells an administrator when the cloud cannot take the video yet", async () => {
  api.uploadImage.mockRejectedValue(new Error("AfuCloud could not accept this image."));
  const onChange = vi.fn();
  render(
    <AttachmentPicker
      scope={{ kind: "report", id: "r1" }}
      value={null}
      onChange={onChange}
      allowVideo
    />,
  );

  const video = new File([new Uint8Array([1, 2, 3])], "teaching.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText("Attach a file", { selector: "input" }), {
    target: { files: [video] },
  });

  expect(await screen.findByRole("status")).toHaveTextContent(VIDEO_UPLOAD_UNAVAILABLE);
  expect(onChange).not.toHaveBeenCalled();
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
  expect(api.uploadImage).toHaveBeenCalledWith(photo);
});
