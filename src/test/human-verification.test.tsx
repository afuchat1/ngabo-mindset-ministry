import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyHumanRequest } from "@/server";

vi.mock("@/lib/human-verification-mode", () => ({
  humanVerificationRequired: true,
  HUMAN_VERIFICATION_DEV_TOKEN: "development-preview",
}));

const { useHumanVerification } = await import("@/lib/use-human-verification");

afterEach(() => {
  vi.unstubAllGlobals();
});

function verifyRequest(init: { token?: string; cookie?: string }) {
  const headers = new Headers({ "content-type": "application/json" });
  if (init.cookie) headers.set("cookie", init.cookie);
  return new Request("https://ngabomma.org/api/verify-human", {
    method: "POST",
    headers,
    body: JSON.stringify({ token: init.token ?? "" }),
  });
}

function siteverifyOk() {
  return vi.fn(async () =>
    Response.json({ success: true, action: "auth", hostname: "ngabomma.org" }),
  );
}

describe("human verification session", () => {
  it("marks the browser as verified after one successful check", async () => {
    const fetchMock = siteverifyOk();
    vi.stubGlobal("fetch", fetchMock);

    const first = await verifyHumanRequest(verifyRequest({ token: "valid-token-value" }), {
      TURNSTILE_SECRET_KEY: "secret",
    });
    expect(first.status).toBe(200);
    const cookie = first.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookie).toMatch(/^ng_human_verified=\d+\.[A-Za-z0-9_-]+$/);

    const second = await verifyHumanRequest(verifyRequest({ cookie }), {
      TURNSTILE_SECRET_KEY: "secret",
    });
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("still rejects requests without a token or a valid session", async () => {
    const fetchMock = siteverifyOk();
    vi.stubGlobal("fetch", fetchMock);

    const missing = await verifyHumanRequest(verifyRequest({}), { TURNSTILE_SECRET_KEY: "secret" });
    expect(missing.status).toBe(400);

    const forged = await verifyHumanRequest(
      verifyRequest({ cookie: "ng_human_verified=9999999999999.forged" }),
      { TURNSTILE_SECRET_KEY: "secret" },
    );
    expect(forged.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("useHumanVerification", () => {
  it("verifies once and keeps the widget verified on later attempts", async () => {
    const fetchMock = vi.fn(async () => Response.json({ success: true }));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useHumanVerification());
    act(() => result.current.onToken("first-token"));

    await act(() => result.current.requireVerification());
    expect(result.current.resetSignal).toBe(0);

    // A second click (for example after a wrong password) reuses the session cookie.
    await act(() => result.current.requireVerification());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.resetSignal).toBe(0);
  });

  it("resets the widget only when a token is rejected", async () => {
    const fetchMock = vi.fn(async () => Response.json({ error: "Human verification failed." }, { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useHumanVerification());
    act(() => result.current.onToken("expired-token"));

    await act(async () => {
      await expect(result.current.requireVerification()).rejects.toThrow(/expired/i);
    });
    expect(result.current.resetSignal).toBe(1);
  });
});
