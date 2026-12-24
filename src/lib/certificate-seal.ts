import type { jsPDF } from "jspdf";
import sealPlate from "@/assets/ngabo-seal-metal.jpg?inline";

// The gold seal printed on every certificate. The metal is a photograph of a
// real embossed foil seal — scalloped rim, beaded ring, engraved grooves, a
// blank band and the NGABO name mark struck into the centre — so it reads as
// metal rather than drawn shapes at print size. The band lettering is set as
// vector text on top of it, so it stays crisp and correctly spelled.

type Rgb = [number, number, number];

// The plate image is square with the seal filling it: the seal's radius is
// PLATE_RATIO of the image's half width, which leaves room for the baked shadow.
const PLATE_RATIO = 360 / 384;

const INK = {
  engrave: [104, 71, 16] as Rgb,
  highlight: [249, 231, 172] as Rgb,
};

// Ring geometry measured off the plate, as fractions of the seal radius.
const RING = {
  bandInner: 0.655,
  bandOuter: 0.785,
  disc: 0.62,
};

const TOP_TEXT = "NGABO (MMA) NETWORK & MINISTRIES";
const BOTTOM_TEXT = "OFFICIAL SEAL";
const TOP_SPAN = 200;
const BOTTOM_SPAN = 100;

function arcText(
  doc: jsPDF,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centreDeg: number,
  spanDeg: number,
  maxSize: number,
  gap: number,
  direction: 1 | -1,
  dx: number,
  dy: number,
  color: Rgb,
) {
  doc.setFont("helvetica", "bold");
  let size = maxSize;
  let width = 0;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    doc.setFontSize(size);
    width = doc.getTextWidth(text) + gap * (text.length - 1);
    const arc = (width / radius) * (180 / Math.PI);
    if (arc <= spanDeg) break;
    size *= spanDeg / arc;
  }
  doc.setFontSize(size);
  doc.setTextColor(color[0], color[1], color[2]);

  const span = (width / radius) * (180 / Math.PI);
  let travelled = 0;
  for (const char of text) {
    const advance = doc.getTextWidth(char) + gap;
    const offset = ((travelled + advance / 2) / radius) * (180 / Math.PI);
    const theta = centreDeg + direction * (offset - span / 2);
    const radians = (theta * Math.PI) / 180;
    doc.text(char, cx + radius * Math.sin(radians) + dx, cy - radius * Math.cos(radians) + dy, {
      angle: centreDeg === 0 ? -theta : 180 - theta,
      align: "center",
    });
    travelled += advance;
  }
}

function struckRingText(
  doc: jsPDF,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centreDeg: number,
  spanDeg: number,
  maxSize: number,
  gap: number,
  direction: 1 | -1,
) {
  // A light edge below the lettering and dark ink on top reads as struck metal.
  arcText(
    doc,
    text,
    cx,
    cy,
    radius,
    centreDeg,
    spanDeg,
    maxSize,
    gap,
    direction,
    0.08,
    0.09,
    INK.highlight,
  );
  arcText(
    doc,
    text,
    cx,
    cy,
    radius,
    centreDeg,
    spanDeg,
    maxSize,
    gap,
    direction,
    0,
    0,
    INK.engrave,
  );
}

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  const plateHalf = radius / PLATE_RATIO;
  doc.addImage(sealPlate, "JPEG", cx - plateHalf, cy - plateHalf, plateHalf * 2, plateHalf * 2);

  const capHeight = (RING.bandOuter - RING.bandInner) * radius * 0.84;
  const maxSize = (capHeight / 0.717) * (72 / 25.4);
  const gap = radius * 0.018;

  struckRingText(doc, TOP_TEXT, cx, cy, radius * RING.bandInner, 0, TOP_SPAN, maxSize, gap, 1);
  struckRingText(
    doc,
    BOTTOM_TEXT,
    cx,
    cy,
    radius * RING.bandOuter,
    180,
    BOTTOM_SPAN,
    maxSize,
    gap,
    -1,
  );

  // Two struck diamonds separate the upper and lower lettering.
  for (const angle of [116, 244]) {
    const radians = (angle * Math.PI) / 180;
    const x = cx + radius * 0.72 * Math.sin(radians);
    const y = cy - radius * 0.72 * Math.cos(radians);
    doc.setFillColor(INK.highlight[0], INK.highlight[1], INK.highlight[2]);
    doc.circle(x + 0.07, y + 0.08, radius * 0.026, "F");
    doc.setFillColor(INK.engrave[0], INK.engrave[1], INK.engrave[2]);
    doc.circle(x, y, radius * 0.024, "F");
  }
}
