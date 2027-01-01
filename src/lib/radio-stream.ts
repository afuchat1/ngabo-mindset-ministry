// MMRadio UG streams. The station addresses live only in this server module and
// are never sent to the browser: the course editor stores a station name, and
// playback goes through /api/radio-stream which proxies the live stream.

type RadioStream = { url: string; available: boolean };

const radioStreams: Record<string, RadioStream> = {
  english: { url: "https://radio.mmradioug.org/live", available: true },
  // The Luganda stream address is ready, but the station is not offered until
  // it is marked available here.
  luganda: { url: "https://mindset2.mmradioug.org/live", available: false },
};

export async function radioStreamResponse(request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const station = new URL(request.url).searchParams.get("station") ?? "";
  const stream = radioStreams[station];
  if (!stream) {
    return Response.json({ error: "Station not found." }, { status: 404 });
  }
  if (!stream.available) {
    return Response.json({ error: "This station is coming soon." }, { status: 403 });
  }

  const headers = new Headers({
    "user-agent": "NGABO-Member-Platform/1.0",
    accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
  });
  const range = request.headers.get("range");
  if (range) headers.set("range", range);

  try {
    const upstream = await fetch(stream.url, { headers, redirect: "follow" });
    if (!upstream.ok && upstream.status !== 206) {
      return Response.json({ error: "The station is not responding right now." }, { status: 502 });
    }
    // Only the audio headers travel back, so the upstream address never leaks.
    const responseHeaders = new Headers({
      "content-type": upstream.headers.get("content-type") ?? "audio/mpeg",
      "cache-control": "no-store",
    });
    for (const name of ["accept-ranges", "content-range", "content-length"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(request.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("Radio stream failed", error);
    return Response.json({ error: "The station is not responding right now." }, { status: 502 });
  }
}
