import { jsPDF } from "jspdf";
import lockupImage from "@/assets/ngabo-mma-lockup.jpg";
import { letterOrg } from "./letters";
import { courseFormatLabelFor, courseExcerpt, isHttpsLink, radioStations } from "./course-media";

// The course as a file a member or a recipient can keep: the banner, the course
// details and the lesson notes laid out on A4, with the ministry's letterhead
// so a printed handout looks like the rest of the platform.
const PAGE = { width: 210, height: 297, margin: 18 };
const SANS = "helvetica";
const SERIF = "times";

export type CourseDocument = {
  title: string;
  description: string;
  banner_url?: string | null;
  content_format?: string | null;
  audio_url?: string | null;
  audio_station?: string | null;
  video_url?: string | null;
  body_html?: string | null;
  price: number;
  currency: string;
};

async function imageData(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw new Error("Could not load an image.");
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read an image."));
    reader.readAsDataURL(blob);
  });
}

function imageFormat(dataUrl: string) {
  const kind = /^data:image\/(png|jpe?g|webp)/i.exec(dataUrl)?.[1]?.toLowerCase() ?? "jpeg";
  return kind === "jpg" ? "JPEG" : kind.toUpperCase();
}

async function picture(src?: string | null) {
  if (!src || !/^https:\/\//i.test(src)) return null;
  try {
    const data = await imageData(src);
    const image = new Image();
    image.src = data;
    await image.decode();
    return { data, ratio: image.naturalHeight / image.naturalWidth, format: imageFormat(data) };
  } catch {
    return null;
  }
}

function paragraphs(html?: string | null) {
  return (html ?? "")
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

function priceLabel(course: CourseDocument) {
  if (!course.price) return "Free";
  try {
    return new Intl.NumberFormat("en-UG", {
      style: "currency",
      currency: course.currency,
      maximumFractionDigits: 0,
    }).format(course.price);
  } catch {
    return `${course.currency} ${course.price}`;
  }
}

export async function coursePdf(course: CourseDocument) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const width = PAGE.width - PAGE.margin * 2;
  const bottom = PAGE.height - PAGE.margin - 12;
  let y = PAGE.margin;

  const lockup = await picture(lockupImage);
  if (lockup) {
    const headWidth = Math.min(54, 24 / lockup.ratio);
    doc.addImage(
      lockup.data,
      lockup.format,
      (PAGE.width - headWidth) / 2,
      y,
      headWidth,
      headWidth * lockup.ratio,
    );
    y += headWidth * lockup.ratio + 4;
  }
  doc.setFont(SANS, "bold").setFontSize(7.5).setTextColor("#DE3F20");
  doc.text(letterOrg.tagline.toUpperCase(), PAGE.width / 2, y, { align: "center" });
  y += 3;
  doc.setDrawColor("#DE3F20").setLineWidth(0.7);
  doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y);
  y += 9;

  const banner = await picture(course.banner_url);
  if (banner) {
    const bannerWidth = width;
    const bannerHeight = Math.min(bannerWidth * banner.ratio, 70);
    const drawWidth = bannerHeight / banner.ratio;
    doc.addImage(
      banner.data,
      banner.format,
      PAGE.margin + (width - drawWidth) / 2,
      y,
      drawWidth,
      bannerHeight,
    );
    y += bannerHeight + 7;
  }

  doc.setTextColor("#1F2937").setFont(SANS, "bold").setFontSize(20);
  for (const line of doc.splitTextToSize(course.title, width) as string[]) {
    doc.text(line, PAGE.margin, y);
    y += 8.5;
  }
  y += 1;

  doc.setFont(SANS, "bold").setFontSize(9).setTextColor("#DE3F20");
  doc.text(
    `${courseFormatLabelFor(course).toUpperCase()} COURSE · ${priceLabel(course).toUpperCase()}`,
    PAGE.margin,
    y,
  );
  y += 7;

  if (course.description.trim()) {
    doc.setFont(SERIF, "normal").setFontSize(11.5).setTextColor("#374151");
    for (const line of doc.splitTextToSize(course.description.trim(), width) as string[]) {
      doc.text(line, PAGE.margin, y);
      y += 5.4;
    }
    y += 3;
  }

  // Every lesson link the course carries is printed, so a course with both an
  // audio and a video lesson keeps both in the handout.
  const mediaLinks = [course.audio_url, course.video_url].filter((link): link is string =>
    isHttpsLink(link),
  );
  const radio = radioStations.find(
    (station) => station.key === course.audio_station && station.available,
  );
  if (mediaLinks.length || radio) {
    doc.setFont(SANS, "normal").setFontSize(9).setTextColor("#1D4ED8");
    if (radio) {
      doc.text(`Audio lesson: MMRadio UG · ${radio.label} (streams inside the course)`, PAGE.margin, y, { maxWidth: width });
      y += 7;
    }
    for (const media of mediaLinks) {
      doc.textWithLink(`Lesson link: ${media}`, PAGE.margin, y, { url: media, maxWidth: width });
      y += 7;
    }
  }

  const notes = paragraphs(course.body_html);
  if (notes.length) {
    doc.setDrawColor("#E5E7EB").setLineWidth(0.3);
    doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y);
    y += 7;
    doc.setFont(SERIF, "normal").setFontSize(11).setTextColor("#111827");
    for (const paragraph of notes) {
      for (const line of doc.splitTextToSize(paragraph, width) as string[]) {
        if (y > bottom) {
          doc.addPage();
          y = PAGE.margin;
        }
        doc.text(line, PAGE.margin, y);
        y += 5.2;
      }
      y += 2.4;
    }
  }

  if (y > bottom) {
    doc.addPage();
    y = PAGE.margin;
  }
  doc.setDrawColor("#DE3F20").setLineWidth(0.6);
  doc.line(
    PAGE.margin,
    PAGE.height - PAGE.margin - 8,
    PAGE.width - PAGE.margin,
    PAGE.height - PAGE.margin - 8,
  );
  doc.setFont(SANS, "normal").setFontSize(8).setTextColor("#6B7280");
  doc.text(
    `${letterOrg.name} · ${letterOrg.website} · ${letterOrg.email}`,
    PAGE.width / 2,
    PAGE.height - PAGE.margin - 3,
    { align: "center" },
  );
  return doc;
}

export function courseFileName(title: string) {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${slug || "course"}.pdf`;
}

export async function downloadCoursePdf(course: CourseDocument) {
  const doc = await coursePdf(course);
  doc.save(courseFileName(course.title));
}

/** The text a share sheet or a chat card shows for a course. */
export function courseShareSummary(course: CourseDocument) {
  return courseExcerpt(course.description || course.body_html, 120);
}
