import { jsPDF } from "jspdf";
import lockupImage from "@/assets/ngabo-mma-lockup.jpg";
import agencyLogo from "@/assets/mindset-media-logo.jpg";
import { letterDateLabel, letterOrg, letterSigners, type LetterFields } from "./letters";

// The letter as a file a recipient can keep: the same letterhead, letter body,
// signature block and footer as the web and emailed copies, laid out on A4.
const PAGE = { width: 210, height: 297, margin: 20 };
const SERIF = "times";
const SANS = "helvetica";

async function imageData(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw new Error("Could not load a letterhead image.");
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read a letterhead image."));
    reader.readAsDataURL(blob);
  });
}

async function heightRatio(dataUrl: string) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  return image.naturalHeight / image.naturalWidth;
}

function fitWidth(ratio: number, maxWidth: number, maxHeight: number) {
  return Math.min(maxWidth, maxHeight / ratio);
}

// A picture written into the letter, ready for the page. One that cannot be
// read (a host that refuses the download) is left out rather than failing the
// whole download.
async function letterPicture(src: string) {
  try {
    const data = await imageData(src);
    return { data, ratio: await heightRatio(data), format: imageFormat(data) };
  } catch {
    return null;
  }
}

type LetterBlock = { kind: "text"; text: string } | { kind: "image"; src: string };

function imageFormat(dataUrl: string) {
  const kind = /^data:image\/(png|jpe?g|webp)/i.exec(dataUrl)?.[1]?.toLowerCase() ?? "jpeg";
  return kind === "jpg" ? "JPEG" : kind.toUpperCase();
}

// Pictures written into the letter come back in order with the paragraphs
// around them, so the PDF keeps the picture where it was placed.
function letterBlocks(html: string): LetterBlock[] {
  const blocks: LetterBlock[] = [];
  for (const part of html.split(/(<img\b[^>]*>)/i)) {
    const source = /^<img\b[^>]*src\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(part);
    if (source) {
      const src = (source[1] ?? source[2] ?? "").trim();
      if (/^https?:\/\//i.test(src)) blocks.push({ kind: "image", src });
      continue;
    }
    for (const paragraph of letterParagraphs(part)) {
      blocks.push({ kind: "text", text: paragraph });
    }
  }
  return blocks;
}

function letterParagraphs(html: string) {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|h1|h2|h3|h4|blockquote)\s*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export async function letterPdf(letter: LetterFields) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const [lockup, logo] = await Promise.all([imageData(lockupImage), imageData(agencyLogo)]);
  const lockupRatio = await heightRatio(lockup);
  const logoRatio = await heightRatio(logo);
  const width = PAGE.width - PAGE.margin * 2;

  // Letterhead
  const headWidth = fitWidth(lockupRatio, 58, 26);
  doc.addImage(
    lockup,
    "JPEG",
    (PAGE.width - headWidth) / 2,
    PAGE.margin,
    headWidth,
    headWidth * lockupRatio,
  );
  let y = PAGE.margin + headWidth * lockupRatio + 5.5;
  doc.setFont(SANS, "bold").setFontSize(7.5).setTextColor("#DE3F20");
  doc.text(letterOrg.tagline.toUpperCase(), PAGE.width / 2, y, { align: "center" });
  y += 3;
  doc.setDrawColor("#DE3F20").setLineWidth(0.8);
  doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y);
  y += 11;

  // The letter itself
  doc.setFont(SERIF, "normal").setFontSize(11).setTextColor("#1f1c18");
  doc.text(letterDateLabel(letter.letter_date), PAGE.margin, y);
  y += 9;

  if (letter.recipient) {
    doc.setFont(SERIF, "bold");
    for (const line of doc.splitTextToSize(letter.recipient, width) as string[]) {
      doc.text(line, PAGE.margin, y);
      y += 5.6;
    }
    y += 4;
  }

  if (letter.subject) {
    doc.setFont(SERIF, "bold").setFontSize(11.5);
    for (const line of doc.splitTextToSize(letter.subject.toUpperCase(), width) as string[]) {
      doc.text(line, PAGE.margin, y);
      y += 6;
    }
    y += 4;
  }

  // The letter body is set a little larger than the letterhead details so the
  // printed page reads comfortably.
  const bottom = PAGE.height - 44;
  doc.setFont(SERIF, "normal").setFontSize(12);
  for (const block of letterBlocks(letter.body)) {
    if (block.kind === "image") {
      const picture = await letterPicture(block.src);
      if (!picture) continue;
      const maxHeight = bottom - PAGE.margin;
      let pictureWidth = Math.min(width, 120);
      let pictureHeight = pictureWidth * picture.ratio;
      if (pictureHeight > maxHeight) {
        pictureHeight = maxHeight;
        pictureWidth = pictureHeight / picture.ratio;
      }
      if (y + pictureHeight > bottom) {
        doc.addPage();
        y = PAGE.margin;
      }
      try {
        doc.addImage(picture.data, picture.format, PAGE.margin, y, pictureWidth, pictureHeight);
      } catch {
        continue;
      }
      y += pictureHeight + 4;
      continue;
    }
    for (const line of doc.splitTextToSize(block.text, width) as string[]) {
      if (y > bottom) {
        doc.addPage();
        y = PAGE.margin;
      }
      doc.text(line, PAGE.margin, y);
      y += 6.2;
    }
    y += 3.5;
  }

  y += 5;
  if (letter.closing) {
    if (y > bottom) {
      doc.addPage();
      y = PAGE.margin;
    }
    doc.text(letter.closing, PAGE.margin, y);
    y += 14;
  }

  const signers = letterSigners(letter.signers);
  const columnWidth = signers.length > 1 ? width / signers.length : width;
  signers.forEach((name, index) => {
    const x = PAGE.margin + columnWidth * index;
    doc.setDrawColor("#1f1c18").setLineWidth(0.3);
    doc.line(x, y, x + columnWidth - 12, y);
    doc.setFont(SERIF, "bold").setFontSize(10.5);
    doc.text(name, x, y + 4.5);
  });
  if (signers.length) y += 10;

  if (letter.signer_role) {
    doc.setFont(SERIF, "normal").setFontSize(9.5).setTextColor("#49443f");
    doc.text(letter.signer_role, PAGE.margin, y + 1);
  }

  // Footer on every page
  const logoWidth = fitWidth(logoRatio, 42, 20);
  for (let page = 1; page <= doc.getNumberOfPages(); page += 1) {
    doc.setPage(page);
    const footTop = PAGE.height - 34;
    doc.setDrawColor("#8d7453").setLineWidth(0.3);
    doc.line(PAGE.margin, footTop, PAGE.width - PAGE.margin, footTop);
    doc.addImage(logo, "JPEG", PAGE.margin, footTop + 5, logoWidth, logoWidth * logoRatio);
    const textX = PAGE.margin + logoWidth + 7;
    let textY = footTop + 8;
    doc.setFont(SANS, "bold").setFontSize(8).setTextColor("#333333");
    doc.text(`${letterOrg.shortName} | ${letterOrg.agency}`, textX, textY);
    doc.setFont(SANS, "normal").setFontSize(7.5);
    for (const line of [
      `Uganda contact: ${letterOrg.address}`,
      `Tel: ${letterOrg.phone} · WhatsApp: ${letterOrg.whatsapp}`,
      `${letterOrg.email} · ${letterOrg.emailAlt} · ${letterOrg.website}`,
    ]) {
      textY += 4;
      doc.text(line, textX, textY);
    }
    textY += 4;
    doc.setFont(SANS, "italic").setTextColor("#8a8070");
    doc.text(letterOrg.tagline, textX, textY);
  }

  return doc;
}

function pdfFileName(subject: string) {
  const slug = subject
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${slug || "letter"}.pdf`;
}

export async function downloadLetterPdf(letter: LetterFields) {
  const doc = await letterPdf(letter);
  doc.save(pdfFileName(letter.subject));
}
