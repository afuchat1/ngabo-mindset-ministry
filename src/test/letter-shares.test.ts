import { describe, expect, it } from "vitest";
import { letterExcerpt, letterShareMarker, parseLetterShareToken } from "@/lib/letter-shares";
import { chatPreviewText } from "@/components/member-platform/chat-attachments";

const token = "check0f0e1d2c3b4a5968778695a4b3c2d1e";

describe("shared letters", () => {
  it("round-trips the marker a chat message carries", () => {
    expect(parseLetterShareToken(letterShareMarker(token))).toBe(token);
    expect(parseLetterShareToken(`  ${letterShareMarker(token)}  `)).toBe(token);
  });

  it("ignores ordinary messages and tokens that cannot be real", () => {
    expect(parseLetterShareToken("Hello team")).toBeNull();
    expect(parseLetterShareToken("[[letter:short]]")).toBeNull();
    expect(parseLetterShareToken(null)).toBeNull();
    expect(parseLetterShareToken(undefined)).toBeNull();
  });

  it("names a shared letter in the chat list and quoted replies", () => {
    expect(chatPreviewText(letterShareMarker(token), null)).toBe("📄 Shared letter");
    expect(chatPreviewText("Hello team", null)).toBe("Hello team");
  });

  it("builds a readable excerpt from the letter body", () => {
    expect(letterExcerpt("<p>Dear Pastor,</p><p>Greetings &amp; blessings.</p>")).toBe(
      "Dear Pastor, Greetings & blessings.",
    );
  });

  it("truncates a long excerpt", () => {
    const excerpt = letterExcerpt(`<p>${"word ".repeat(60)}</p>`, 20);
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(21);
  });
});
