import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { videoLink, videoMessageLabel } from "@/lib/video-links";
import { ChatVideoPreview } from "@/components/member-platform/chat-video";

afterEach(cleanup);

describe("video link parsing", () => {
  it("reads every YouTube link shape", () => {
    for (const href of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ?t=30",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
      "www.youtube.com/watch?v=dQw4w9WgXcQ",
    ]) {
      const link = videoLink(href);
      expect(link?.kind).toBe("embed");
      expect(link && "src" in link ? link.src : "").toContain(
        "youtube-nocookie.com/embed/dQw4w9WgXcQ",
      );
    }
  });

  it("reads Vimeo, TikTok and direct video files", () => {
    const vimeo = videoLink("https://vimeo.com/123456789");
    expect(vimeo?.kind).toBe("embed");
    expect(vimeo && "src" in vimeo ? vimeo.src : "").toBe(
      "https://player.vimeo.com/video/123456789",
    );

    const tiktok = videoLink("https://www.tiktok.com/@ngabo/video/7311111111111111111");
    expect(tiktok).toMatchObject({ kind: "external", label: "TikTok video" });

    expect(videoLink("https://cdn.example.com/clip.mp4")?.kind).toBe("file");
  });

  it("leaves ordinary links alone", () => {
    expect(videoLink("https://example.com/about")).toBeNull();
    expect(videoLink("https://youtube.com/@ngabo")).toBeNull();
    expect(videoLink("")).toBeNull();
  });

  it("labels a message that is only a video link", () => {
    expect(videoMessageLabel("https://youtu.be/dQw4w9WgXcQ")).toBe("🎬 YouTube video");
    expect(videoMessageLabel("https://www.tiktok.com/@ngabo/video/7311111111111111111")).toBe(
      "🎬 TikTok video",
    );
    expect(videoMessageLabel("Watch this https://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(videoMessageLabel("hello")).toBeNull();
  });
});

describe("video preview in a chat message", () => {
  it("shows a poster that plays the YouTube video in place", () => {
    render(<ChatVideoPreview href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />);

    const play = screen.getByRole("button", { name: "Play YouTube video" });
    expect(play).toBeInTheDocument();
    expect(screen.getByAltText("")).toHaveAttribute(
      "src",
      "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    );
    expect(document.querySelector("iframe")).toBeNull();

    fireEvent.click(play);

    const frame = document.querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
    );
    expect(frame?.getAttribute("allow")).toContain("autoplay");
  });

  it("sends a TikTok link out to TikTok", () => {
    render(<ChatVideoPreview href="https://www.tiktok.com/@ngabo/video/7311111111111111111" />);

    const card = screen.getByRole("link");
    expect(card).toHaveAttribute("href", "https://www.tiktok.com/@ngabo/video/7311111111111111111");
    expect(card).toHaveAttribute("target", "_blank");
    expect(screen.getByText("Opens on TikTok")).toBeInTheDocument();
  });

  it("plays a direct video file in its own player", () => {
    render(<ChatVideoPreview href="https://cdn.example.com/clip.mp4" />);
    const video = document.querySelector("video");
    expect(video).toHaveAttribute("src", "https://cdn.example.com/clip.mp4");
    expect(video).toHaveAttribute("controls");
  });
});
