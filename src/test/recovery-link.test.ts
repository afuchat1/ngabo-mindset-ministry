import { describe, expect, it, vi } from "vitest";

import { forwardRecoveryLink, isRecoveryLink } from "@/lib/recovery-link";

function fakeLocation(pathname: string, search = "", hash = "") {
  return { pathname, search, hash, replace: vi.fn() } as unknown as Location & {
    replace: ReturnType<typeof vi.fn>;
  };
}

describe("password recovery links", () => {
  it("recognises the implicit recovery hash Supabase returns", () => {
    expect(isRecoveryLink("", "#access_token=abc&refresh_token=def&type=recovery")).toBe(true);
  });

  it("recognises a PKCE recovery link", () => {
    expect(isRecoveryLink("?token_hash=abc&type=recovery", "")).toBe(true);
  });

  it("ignores ordinary visits", () => {
    expect(isRecoveryLink("", "")).toBe(false);
    expect(isRecoveryLink("?page=2", "#section")).toBe(false);
  });

  it("moves a recovery link that landed on the home page to the reset page", () => {
    const location = fakeLocation("/", "", "#access_token=abc&type=recovery");

    expect(forwardRecoveryLink(location)).toBe(true);
    expect(location.replace).toHaveBeenCalledWith("/reset-password#access_token=abc&type=recovery");
  });

  it("keeps a PKCE token hash when forwarding", () => {
    const location = fakeLocation("/auth", "?token_hash=abc&type=recovery");

    expect(forwardRecoveryLink(location)).toBe(true);
    expect(location.replace).toHaveBeenCalledWith("/reset-password?token_hash=abc&type=recovery");
  });

  it("leaves the reset page alone so it can use the token", () => {
    const location = fakeLocation("/reset-password", "", "#access_token=abc&type=recovery");

    expect(forwardRecoveryLink(location)).toBe(false);
    expect(location.replace).not.toHaveBeenCalled();
  });
});
