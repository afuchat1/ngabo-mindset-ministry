import { z } from "zod";
import { jsPDF } from "jspdf";
import { drawCertificateSeal } from "@/lib/certificate-seal";

// Performance reports, certificates and newsletters share this module so the
// member dashboard, the administration workspace and the server functions all
// describe the same records.

export const performanceOptions = [
  "Excellent",
  "Very good",
  "Good",
  "Satisfactory",
  "Needs improvement",
] as const;

export type CourseReport = {
  id: string;
  user_id: string;
  course_id: string | null;
  title: string;
  summary: string;
  body: string;
  performance: string;
  created_at: string;
  updated_at: string;
};

export type Certificate = {
  id: string;
  user_id: string;
  course_id: string | null;
  certificate_number: string;
  recipient_name: string;
  course_title: string;
  achievement: string;
  issued_on: string;
  email_message: string;
  emailed_at: string | null;
  created_at: string;
};

export type Newsletter = {
  id: string;
  subject: string;
  body: string;
  status: "draft" | "sent";
  recipient_count: number;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MemberOption = {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
};

export const courseReportSchema = z.object({
  id: z.string().uuid().optional(),
  user_id: z.string().uuid(),
  course_id: z.string().uuid().nullish(),
  title: z.string().trim().min(1, "Give this report a title").max(160),
  summary: z.string().trim().max(600),
  body: z.string().trim().max(20000),
  performance: z.string().trim().max(60),
});
export type CourseReportInput = z.infer<typeof courseReportSchema>;

export const certificateSchema = z.object({
  user_id: z.string().uuid(),
  course_id: z.string().uuid().nullish(),
  recipient_name: z.string().trim().min(1, "Enter the recipient name").max(160),
  course_title: z.string().trim().min(1, "Enter the course title").max(160),
  achievement: z.string().trim().max(120),
  issued_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the issue date")
    .optional(),
  email_message: z.string().trim().max(20000).optional(),
});
export type CertificateInput = z.infer<typeof certificateSchema>;

export const newsletterSchema = z.object({
  id: z.string().uuid().optional(),
  subject: z.string().trim().min(1, "Give this newsletter a subject").max(160),
  body: z.string().trim().min(1, "Write the newsletter message").max(40000),
});
export type NewsletterInput = z.infer<typeof newsletterSchema>;

// Rich text arrives from the administration editor as HTML. Only the tags the
// editor produces are kept, and scripts, event handlers and javascript: links
// are removed before anything is stored or emailed.
export function sanitizeRichText(html: string) {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|form)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*("|')/gi, '$1="#"')
    .trim();
}

export function memberDisplayName(member?: Pick<MemberOption, "first_name" | "last_name"> | null) {
  return [member?.first_name, member?.last_name].filter(Boolean).join(" ").trim() || "Member";
}

export function formatRecordDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value.length <= 10 ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" }).format(
        date,
      );
}

export type CertificateDetails = {
  recipientName: string;
  courseTitle: string;
  achievement?: string;
  certificateNumber: string;
  issuedOn: string;
};

// A printable A4 landscape certificate, drawn with the standard PDF fonts so it
// renders identically in the browser download and in the emailed attachment.
export function certificatePdf(details: CertificateDetails): Uint8Array {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const width = 297;
  const height = 210;
  const center = width / 2;

  doc.setFillColor(253, 251, 245);
  doc.rect(0, 0, width, height, "F");

  doc.setDrawColor(222, 63, 32);
  doc.setLineWidth(1.8);
  doc.rect(9, 9, width - 18, height - 18);
  doc.setDrawColor(197, 160, 61);
  doc.setLineWidth(0.6);
  doc.rect(13, 13, width - 26, height - 26);

  doc.setTextColor(120, 96, 20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setCharSpace(1.6);
  doc.text("NGABO (MMA) NETWORK & MINISTRIES", center, 34, { align: "center" });
  doc.setCharSpace(0);

  doc.setTextColor(33, 33, 33);
  doc.setFont("times", "bold");
  doc.setFontSize(36);
  doc.text("Certificate", center, 54, { align: "center" });
  doc.setFontSize(15);
  doc.setCharSpace(4);
  doc.text("OF COMPLETION", center, 64, { align: "center" });
  doc.setCharSpace(0);

  doc.setFont("times", "italic");
  doc.setFontSize(12);
  doc.setTextColor(90, 90, 90);
  doc.text("This certificate is proudly presented to", center, 80, { align: "center" });

  doc.setFont("times", "bold");
  doc.setFontSize(28);
  doc.setTextColor(222, 63, 32);
  doc.text(details.recipientName, center, 98, { align: "center" });

  doc.setDrawColor(197, 160, 61);
  doc.setLineWidth(0.4);
  doc.line(center - 70, 104, center + 70, 104);

  doc.setFont("times", "italic");
  doc.setFontSize(12);
  doc.setTextColor(90, 90, 90);
  doc.text("for successfully completing the course", center, 118, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(33, 33, 33);
  doc.text(details.courseTitle, center, 132, { align: "center", maxWidth: 220 });

  if (details.achievement?.trim()) {
    doc.setFont("times", "italic");
    doc.setFontSize(12);
    doc.setTextColor(120, 96, 20);
    doc.text(details.achievement.trim(), center, 144, { align: "center", maxWidth: 220 });
  }

  doc.setDrawColor(33, 33, 33);
  doc.setLineWidth(0.3);
  doc.line(200, 168, 250, 168);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(33, 33, 33);
  doc.text("Apostle Ngabo Alex", 225, 174, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(110, 110, 110);
  doc.text("Founder & Director", 225, 179, { align: "center" });

  drawCertificateSeal(doc, 47, 167, 19.5);

  doc.setFontSize(9);
  doc.setTextColor(70, 70, 70);
  doc.text(`Issued on ${formatRecordDate(details.issuedOn)}`, 78, 164);
  doc.text(`Certificate no. ${details.certificateNumber}`, 78, 171);

  doc.setFontSize(8);
  doc.setTextColor(140, 140, 140);
  doc.text("ngabomma.org", center, 192, { align: "center" });

  return new Uint8Array(doc.output("arraybuffer"));
}

function base64(bytes: Uint8Array) {
  if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function certificatePdfBase64(details: CertificateDetails) {
  return base64(certificatePdf(details));
}

export function downloadCertificate(details: CertificateDetails) {
  const bytes = certificatePdf(details);
  const url = URL.createObjectURL(
    new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `NGABO-certificate-${details.certificateNumber}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const EMAIL_FRAME = (inner: string) => `
<div style="margin:0;padding:24px;background:#f6f3ec;font-family:Helvetica,Arial,sans-serif;color:#212121;">
  <div style="max-width:600px;margin:0 auto;background:#fffdf8;border:1px solid #e6ddc9;border-radius:14px;overflow:hidden;">
    <div style="background:#212121;padding:18px 26px;color:#f5d76e;font-size:13px;letter-spacing:2px;font-weight:bold;">NGABO (MMA) NETWORK &amp; MINISTRIES</div>
    <div style="padding:26px;font-size:15px;line-height:1.65;">${inner}</div>
    <div style="padding:16px 26px;border-top:1px solid #eee3d2;font-size:12px;color:#8a8070;">NGABO (MMA) Network &amp; Ministries · ngabomma.org</div>
  </div>
</div>`;

export function certificateEmailHtml(details: CertificateDetails, firstName: string, message = "") {
  return EMAIL_FRAME(`
    <p style="margin:0 0 14px;">Hello ${firstName || "there"},</p>
    ${message.trim() ? `<div style="margin:0 0 16px;">${message}</div>` : ""}
    <p style="margin:0 0 14px;">Congratulations on completing <strong>${details.courseTitle}</strong>. Your certificate is attached to this email as a PDF, and a copy is always available in your NGABO member dashboard.</p>
    <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:14px;">
      <tr><td style="padding:8px 0;color:#8a8070;">Certificate number</td><td style="padding:8px 0;font-weight:bold;">${details.certificateNumber}</td></tr>
      <tr><td style="padding:8px 0;color:#8a8070;">Course</td><td style="padding:8px 0;font-weight:bold;">${details.courseTitle}</td></tr>
      <tr><td style="padding:8px 0;color:#8a8070;">Issued on</td><td style="padding:8px 0;font-weight:bold;">${formatRecordDate(details.issuedOn)}</td></tr>
    </table>
    <p style="margin:0;">Keep advancing,<br/><strong>Apostle Ngabo Alex</strong><br/>NGABO (MMA) Network &amp; Ministries</p>`);
}

export function newsletterEmailHtml(subject: string, body: string) {
  return EMAIL_FRAME(
    `<h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;">${subject}</h1>${body}`,
  );
}

export function richTextToPlain(html: string) {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|h1|h2|h3|h4|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
