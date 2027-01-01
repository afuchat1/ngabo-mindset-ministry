import { afterEach, describe, expect, it, vi } from "vitest";
import { radioStreamResponse } from "@/lib/radio-stream";

afterEach(() => {
  vi.unstubAllGlobals();
});

function request(path: string, init?: RequestInit) {
  return new Request(`https://ngabomma.org${path}`, init);
}

describe("MMRadio UG stream proxy", () => {
  it("streams the English station without revealing its address", async () => {
    const fetchMock = vi.fn(async () =>
      new Response("audio-bytes", {
        status: 200,
        headers: { "content-type": "audio/mpeg", "x-upstream": "https://radio.mmradioug.org/live" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await radioStreamResponse(request("/api/radio-stream?station=english"));

    expect(fetchMock).toHaveBeenCalledWith(
      "https://radio.mmradioug.org/live",
      expect.anything(),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-upstream")).toBeNull();
    expect(await response.text()).toBe("audio-bytes");
  });

  it("refuses the Luganda station until it is marked available", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await radioStreamResponse(request("/api/radio-stream?station=luganda"));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "This station is coming soon." });
  });

  it("rejects unknown stations and non-read methods", async () => {
    const unknown = await radioStreamResponse(request("/api/radio-stream?station=other"));
    expect(unknown.status).toBe(404);
    const post = await radioStreamResponse(request("/api/radio-stream?station=english", { method: "POST" }));
    expect(post.status).toBe(405);
  });
});
