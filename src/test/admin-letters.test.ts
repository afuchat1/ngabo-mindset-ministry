import { describe, expect, it } from "vitest";
import {
  letterDateLabel,
  letterEmailHtml,
  letterOrg,
  letterPlainText,
  letterSigners,
  todayInKampala,
  LETTER_LOGO_URL,
  type LetterFields,
} from "@/lib/letters";

const letter: LetterFields = {
  recipient: "To whom it may concern",
  subject: "Official send-off",
  body: "<p>On behalf of NGABO we extend our blessings.</p><ul><li>Prayer &amp; mentoring</li></ul>",
  closing: "With gratitude and blessings,",
  signers: "Barbara Ntege, Rebecca Tekyala",
  signer_role: "For and on behalf of NGABO (MMA) Network and Ministries",
  letter_date: "2026-12-17",
};

describe("letter helpers", () => {
  it("formats the letter date without shifting the day", () => {
    expect(letterDateLabel("2026-12-17")).toBe("17 December 2026");
  });

  it("splits several signers", () => {
    expect(letterSigners("Barbara Ntege, Rebecca Tekyala\nJohn Doe")).toEqual([
      "Barbara Ntege",
      "Rebecca Tekyala",
      "John Doe",
    ]);
  });

  it("uses the Kampala date for a new letter", () => {
    expect(todayInKampala(new Date("2026-12-21T22:30:00Z"))).toBe("2026-12-22");
  });

  it("builds a branded email carrying the platform contact details", () => {
    const html = letterEmailHtml(letter);
    expect(html).toContain("NGABO (MMA) NETWORK &amp; MINISTRIES");
    expect(html).toContain(letterOrg.email);
    expect(html).toContain(letterOrg.website);
    expect(html).toContain("Barbara Ntege");
    expect(html).toContain("<li>Prayer &amp; mentoring</li>");
    expect(html).toContain("17 December 2026");
  });

  it("lays the email footer out like the printed letter: logo beside the details", () => {
    const html = letterEmailHtml(letter);
    expect(html).toContain(LETTER_LOGO_URL);
    expect(html).toContain('class="ng-foot-logo"');
    expect(html).toContain("Mindset Media Agency");
    expect(html).toContain(letterOrg.address);
    expect(html).toContain(letterOrg.whatsapp);
    expect(html).toContain(`font-style:italic;">${letterOrg.tagline}`);
    // The mobile rule stacks the logo above the details instead of squeezing them.
    expect(html).toContain("@media only screen and (max-width:520px)");
  });

  it("escapes typed fields so they cannot inject markup", () => {
    const html = letterEmailHtml({ ...letter, subject: "<script>alert(1)</script>" });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("provides a plain-text version of the same letter", () => {
    const text = letterPlainText(letter);
    expect(text).toContain("On behalf of NGABO we extend our blessings.");
    expect(text).toContain("Barbara Ntege");
    expect(text).not.toContain("<p>");
  });
});
