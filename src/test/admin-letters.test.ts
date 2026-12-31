import { describe, expect, it } from "vitest";
import {
  letterDateLabel,
  letterEmailBody,
  letterEmailHtml,
  letterOrg,
  letterPlainText,
  letterSearchText,
  letterSigners,
  letterSchema,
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

  it("keeps a picture written into the letter in the emailed copy", () => {
    const body = '<p>See the photo:</p><img src="https://example.com/photo.jpg" alt="Letter image" />';
    const html = letterEmailHtml({ ...letter, body });
    expect(html).toContain('src="https://example.com/photo.jpg"');
    // Mail clients ignore the site stylesheet, so the picture is sized inline.
    expect(letterEmailBody(body)).toContain("max-width:100%");
    expect(letterEmailBody(body)).toContain("height:auto");
    expect(letterEmailBody(body)).not.toContain("/ style=");
  });

  it("finds a letter by its subject, recipient or letter text", () => {
    expect(letterSearchText(letter)).toContain("official send-off");
    expect(letterSearchText(letter)).toContain("to whom it may concern");
    expect(letterSearchText(letter)).toContain("on behalf of ngabo");
    expect(letterSearchText(letter)).not.toContain("<p>");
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

  it("prints a typed signature above the signer's name in the emailed letter", () => {
    const html = letterEmailHtml({
      ...letter,
      signatures: {
        "Barbara Ntege": { mode: "type", value: "Barbara Ntege", color: "#343c6a" },
      },
    });
    expect(html).toContain("Barbara Ntege");
    expect(html).toContain('font-family:"Segoe Script"');
    expect(html).toContain("color:#343c6a");
  });

  it("places a drawn signature image above the signer's name", () => {
    const drawn = "data:image/png;base64,iVBORw0KGgo=";
    const html = letterEmailHtml({
      ...letter,
      signatures: { "Rebecca Tekyala": { mode: "draw", value: drawn } },
    });
    expect(html).toContain(`src="${drawn}"`);
    expect(html).toContain('alt="Signature of Rebecca Tekyala"');
  });

  it("rejects a signature that is not a safe image or plain typed name", () => {
    const base = { ...letter, signatures: {} };
    expect(
      letterSchema.safeParse({
        ...base,
        signatures: { "Barbara Ntege": { mode: "type", value: "Barbara Ntege" } },
      }).success,
    ).toBe(true);
    expect(
      letterSchema.safeParse({
        ...base,
        signatures: {
          "Barbara Ntege": { mode: "draw", value: "javascript:alert(1)" },
        },
      }).success,
    ).toBe(false);
  });

  it("provides a plain-text version of the same letter", () => {
    const text = letterPlainText(letter);
    expect(text).toContain("On behalf of NGABO we extend our blessings.");
    expect(text).toContain("Barbara Ntege");
    expect(text).not.toContain("<p>");
  });
});
