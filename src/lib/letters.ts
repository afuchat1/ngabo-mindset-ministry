import { z } from "zod";

// The organisation's letterhead details, shared by the printable letter, the
// emailed copy and the administration composer so every letter carries the same
// contact information as the platform itself.
export const letterOrg = {
  name: "NGABO (MMA) Network & Ministries",
  shortName: "NGABO (MMA) NETWORK",
  agency: "Mindset Media Agency",
  tagline: "Networking with the relationships that matter",
  email: "apostlengabo@afuchat.com",
  emailAlt: "apostlengabo@gmail.com",
  website: "www.ngabomma.org",
  phone: "+256 706 183 826 / +256 786 572 202",
  whatsapp: "+44 7405 314342",
  address: "Lunyo – Entebbe, Uganda · P.O. Box 834",
} as const;

// The emailed copy needs an absolute address for the footer logo, because mail
// clients cannot read the bundled asset. The file lives in public/ and is
// deployed with the site.
export const LETTER_LOGO_URL = "https://www.ngabomma.org/mindset-media-logo.jpg";

// A signer's handwritten or typed signature, saved with the letter and shown
// above their name on the printed, emailed and shared copies.
export type LetterSignature = {
  mode: "draw" | "type";
  value: string;
  color?: string | undefined;
};

export type LetterSignatures = Record<string, LetterSignature>;

export type LetterFields = {
  recipient: string;
  subject: string;
  body: string;
  closing: string;
  signers: string;
  signer_role: string;
  letter_date: string;
  signatures?: LetterSignatures | undefined;
};

export type Letter = LetterFields & {
  id: string;
  status: "draft" | "sent";
  sent_to: string | null;
  sent_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export function todayInKampala(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const blankLetter: LetterFields = {
  recipient: "To whom it may concern",
  subject: "",
  body: "",
  closing: "With gratitude and blessings,",
  signers: "",
  signer_role: "For and on behalf of NGABO (MMA) Network and Ministries",
  letter_date: todayInKampala(),
  signatures: {},
};

export const letterSignatureSchema = z
  .object({
    mode: z.enum(["draw", "type"]),
    value: z.string().trim().min(1).max(400000),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex ink colour")
      .optional(),
  })
  .refine(
    (signature) =>
      signature.mode === "type"
        ? signature.value.length <= 120
        : /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(signature.value),
    "Signature could not be read",
  );

export const letterSchema = z.object({
  id: z.string().uuid().optional(),
  recipient: z.string().trim().min(1, "Say who the letter is addressed to").max(400),
  subject: z.string().trim().min(1, "Give this letter a subject").max(200),
  body: z.string().trim().min(1, "Write the letter").max(40000),
  closing: z.string().trim().max(160),
  signers: z.string().trim().max(300),
  signer_role: z.string().trim().max(240),
  letter_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the letter date"),
  signatures: z.record(z.string().max(300), letterSignatureSchema).optional(),
});
export type LetterInput = z.infer<typeof letterSchema>;

export function letterDateLabel(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
}

export function letterSigners(value: string) {
  return value
    .split(/[\n,]+/)
    .map((name) => name.trim())
    .filter(Boolean);
}

// The saved signature belonging to one signer, if it has been signed.
export function letterSignatureFor(
  letter: LetterFields,
  name: string,
): LetterSignature | null {
  const signature = letter.signatures?.[name];
  return signature && signature.value ? signature : null;
}

export const LETTER_SIGNATURE_FONT =
  '"Segoe Script", "Bradley Hand", "Brush Script MT", "Lucida Handwriting", cursive';

// Pictures and links written into a letter need their own inline styling once
// the letter leaves the site, because mail clients ignore the site's stylesheet.
export function letterEmailBody(html: string) {
  return html
    .replace(/<img\b([^>]*)>/gi, (_tag, attributes: string) => {
      const attrs = attributes.replace(/\s*\/\s*$/, "");
      return /style\s*=/i.test(attrs)
        ? `<img${attrs}>`
        : `<img${attrs} style="display:block;max-width:100%;height:auto;margin:12px 0;">`;
    })
    .replace(/<a\b([^>]*)>/gi, (_tag, attributes: string) => {
      const attrs = attributes.replace(/\s*\/\s*$/, "");
      return /style\s*=/i.test(attrs)
        ? `<a${attrs}>`
        : `<a${attrs} style="color:#de3f20;text-decoration:underline;">`;
    });
}

// Everything a search of the letters page looks through, as one lowercase line.
export function letterSearchText(letter: LetterFields) {
  const body = letter.body
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
  return [
    letter.subject,
    letter.recipient,
    body,
    letter.signers,
    letter.signer_role,
    letterDateLabel(letter.letter_date),
  ]
    .join(" ")
    .toLowerCase();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// A branded copy of the letter for email: the letterhead, the letter itself and
// the contact footer, written with inline styles so mail clients keep the layout.
export function letterEmailHtml(letter: LetterFields) {
  const signers = letterSigners(letter.signers);
  const signatureCells = signers
    .map((name) => {
      const signature = letterSignatureFor(letter, name);
      const ink = escapeHtml(signature?.color ?? "#1f1c18");
      const mark = !signature
        ? `<div style="height:30px;"></div>`
        : signature.mode === "draw"
          ? `<img src="${escapeHtml(signature.value)}" alt="Signature of ${escapeHtml(name)}" style="display:block;max-height:46px;max-width:190px;width:auto;height:auto;margin:0 0 2px;">`
          : `<div style="font-family:${LETTER_SIGNATURE_FONT};font-size:24px;line-height:1.25;color:${ink};margin:0 0 2px;">${escapeHtml(signature.value)}</div>`;
      return `<td style="padding:26px 24px 0 0;vertical-align:bottom;font-size:14px;color:#1f1c18;">
          ${mark}
          <div style="border-top:1px solid #1f1c18;padding-top:6px;font-weight:bold;">${escapeHtml(name)}</div>
        </td>`;
    })
    .join("");
  return `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@media only screen and (max-width:520px){
  .ng-foot-cell{display:block !important;width:100% !important;padding:0 0 12px !important;}
  .ng-foot-logo{width:150px !important;}
}
</style>
</head><body style="margin:0;background:#f4f1ea;">
  <div style="padding:24px 12px;font-family:Georgia,'Times New Roman',serif;color:#1f1c18;">
    <div style="max-width:720px;margin:0 auto;background:#ffffff;padding:36px 34px;">
      <div style="text-align:center;border-bottom:3px solid #DE3F20;padding-bottom:14px;">
        <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:3px;font-weight:bold;color:#DE3F20;">${escapeHtml(letterOrg.name.toUpperCase())}</p>
        <p style="margin:6px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:2px;color:#6b6259;">${escapeHtml(letterOrg.tagline.toUpperCase())}</p>
      </div>
      <p style="margin:26px 0 0;font-size:14px;">${escapeHtml(letterDateLabel(letter.letter_date))}</p>
      <p style="margin:16px 0 0;font-size:14px;font-weight:bold;white-space:pre-line;">${escapeHtml(letter.recipient)}</p>
      <p style="margin:14px 0 0;font-size:16px;font-weight:bold;text-transform:uppercase;line-height:1.4;">${escapeHtml(letter.subject)}</p>
      <div style="margin-top:16px;font-size:16px;line-height:1.72;">${letterEmailBody(letter.body)}</div>
      ${letter.closing ? `<p style="margin:24px 0 0;font-size:14px;">${escapeHtml(letter.closing)}</p>` : ""}
      ${signers.length ? `<table role="presentation" style="border-collapse:collapse;"><tr>${signatureCells}</tr></table>` : ""}
      ${letter.signer_role ? `<p style="margin:10px 0 0;font-size:13px;color:#49443f;">${escapeHtml(letter.signer_role)}</p>` : ""}
      <div style="margin-top:34px;border-top:1px solid #8d7453;padding-top:16px;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.55;color:#333333;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
          <tr>
            <td class="ng-foot-cell" width="170" valign="middle" style="padding:0 22px 0 0;">
              <img class="ng-foot-logo" src="${escapeHtml(LETTER_LOGO_URL)}" alt="${escapeHtml(letterOrg.agency)}" width="168" style="display:block;width:168px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;">
            </td>
            <td class="ng-foot-cell" valign="middle" style="color:#333333;">
              <p style="margin:0 0 2px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(letterOrg.shortName)} | ${escapeHtml(letterOrg.agency)}</p>
              <p style="margin:0;">Uganda contact: ${escapeHtml(letterOrg.address)}</p>
              <p style="margin:0;">Tel: ${escapeHtml(letterOrg.phone)} · WhatsApp: ${escapeHtml(letterOrg.whatsapp)}</p>
              <p style="margin:0;">${escapeHtml(letterOrg.email)} · ${escapeHtml(letterOrg.emailAlt)} · ${escapeHtml(letterOrg.website)}</p>
              <p style="margin:3px 0 0;color:#8a8070;font-style:italic;">${escapeHtml(letterOrg.tagline)}</p>
            </td>
          </tr>
        </table>
      </div>
    </div>
  </div>
</body></html>`;
}

// The plain-text alternative for the same email.
export function letterPlainText(letter: LetterFields) {
  const body = letter.body
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|h1|h2|h3|h4|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
  return [
    letterDateLabel(letter.letter_date),
    "",
    letter.recipient,
    "",
    letter.subject.toUpperCase(),
    "",
    body,
    "",
    letter.closing,
    "",
    ...letterSigners(letter.signers),
    letter.signer_role,
    "",
    `${letterOrg.shortName} | ${letterOrg.agency}`,
    `${letterOrg.email} · ${letterOrg.emailAlt} · ${letterOrg.website}`,
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
