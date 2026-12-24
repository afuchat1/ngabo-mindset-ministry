import type { jsPDF } from "jspdf";
import sealPlate from "@/assets/ngabo-seal-metal.jpg?inline";

// The gold seal printed on every certificate. The metal is a photograph of a
// real embossed foil seal — scalloped rim, beaded ring, engraved grooves and a
// blank inner disc — so it reads as metal rather than drawn shapes at print
// size. Every word on the seal is set as vector text on top of the plate: the
// band lettering runs around the rim at one shared letter height and the NGABO
// name sits struck in the centre, each in a fixed position, so nothing shifts
// or wraps between certificates.

type Rgb = [number, number, number];

// The plate image is square with the seal filling it: the seal's radius is
// PLATE_RATIO of the image's half width, which leaves room for the baked shadow.
const PLATE_RATIO = 360 / 384;

const INK = {
  engrave: [104, 71, 16] as Rgb,
  highlight: [249, 231, 172] as Rgb,
};

// Ring geometry measured off the plate, as fractions of the seal radius. The
// blank band the lettering sits in runs between the engraved inner circle and
// the beaded ring.
const RING = {
  bandInner: 0.635,
  bandOuter: 0.79,
  disc: 0.62,
};
const BAND_CENTRE = (RING.bandInner + RING.bandOuter) / 2;

const TOP_TEXT = "NGABO (MMA) NETWORK & MINISTRIES";
const BOTTOM_TEXT = "OFFICIAL SEAL";
const NAME_TEXT = "NGABO";
const TOP_SPAN = 200;

// Helvetica's cap height as a share of the em, used to centre the lettering in
// the band and the name mark on the disc.
const CAP_RATIO = 0.717;
const MM_PER_PT = 25.4 / 72;

function letterWidth(doc: jsPDF, text: string, gap: number) {
  return doc.getTextWidth(text) + gap * (text.length - 1);
}

// Shrinks the type until the whole string fits the arc it has to run along.
function fitToArc(doc: jsPDF, text: string, radius: number, spanDeg: number, gap: number) {
  const maxSize = ((RING.bandOuter - RING.bandInner) * radius * 0.86 * (72 / 25.4)) / CAP_RATIO;
  doc.setFont("helvetica", "bold");
  let size = maxSize;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    doc.setFontSize(size);
    const arc = (letterWidth(doc, text, gap) / radius) * (180 / Math.PI);
    if (arc <= spanDeg) break;
    size *= spanDeg / arc;
  }
  doc.setFontSize(size);
  return { size, width: letterWidth(doc, text, gap) };
}

function arcText(
  doc: jsPDF,
  text: string,
  width: number,
  cx: number,
  cy: number,
  radius: number,
  centreDeg: number,
  gap: number,
  direction: 1 | -1,
  dx: number,
  dy: number,
  color: Rgb,
) {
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

// Draws one arc of the band at a given type size and returns the angle it
// covers, so the separators can be placed in the middle of the gaps.
function struckRingText(
  doc: jsPDF,
  text: string,
  cx: number,
  cy: number,
  sealRadius: number,
  size: number,
  gap: number,
  direction: 1 | -1,
) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(size);
  const width = letterWidth(doc, text, gap);

  // The baseline is placed from the cap height so every word sits in the middle
  // of the band, with the same clearance towards the rim and the inner circle.
  const capHeight = size * MM_PER_PT * CAP_RATIO;
  const radius = sealRadius * BAND_CENTRE - (direction === 1 ? capHeight / 2 : -capHeight / 2);
  const centreDeg = direction === 1 ? 0 : 180;

  // A light edge below the lettering and dark ink on top reads as struck metal.
  arcText(doc, text, width, cx, cy, radius, centreDeg, gap, direction, 0.08, 0.09, INK.highlight);
  arcText(doc, text, width, cx, cy, radius, centreDeg, gap, direction, 0, 0, INK.engrave);

  return (width / radius) * (180 / Math.PI);
}

function struckCentreName(doc: jsPDF, cx: number, cy: number, radius: number) {
  // One line, always the same width relative to the disc, so the name never
  // wraps or drifts.
  const target = radius * RING.disc * 1.3;
  const gapRatio = 0.12;
  doc.setFont("helvetica", "bold");
  let size = target / 3.8 / MM_PER_PT;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    doc.setFontSize(size);
    const width =
      doc.getTextWidth(NAME_TEXT) + size * MM_PER_PT * gapRatio * (NAME_TEXT.length - 1);
    if (Math.abs(width - target) < 0.02) break;
    size *= target / width;
  }
  doc.setFontSize(size);

  const gap = size * MM_PER_PT * gapRatio;
  const width = doc.getTextWidth(NAME_TEXT) + gap * (NAME_TEXT.length - 1);
  const capHeight = size * MM_PER_PT * CAP_RATIO;
  const baseline = cy + capHeight / 2;

  const draw = (dx: number, dy: number, color: Rgb) => {
    doc.setTextColor(color[0], color[1], color[2]);
    let x = cx - width / 2;
    for (const char of NAME_TEXT) {
      const advance = doc.getTextWidth(char);
      doc.text(char, x + advance / 2 + dx, baseline + dy, { align: "center" });
      x += advance + gap;
    }
  };

  draw(0.07, 0.08, INK.highlight);
  draw(0, 0, INK.engrave);
}

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  const plateHalf = radius / PLATE_RATIO;
  doc.addImage(sealPlate, "JPEG", cx - plateHalf, cy - plateHalf, plateHalf * 2, plateHalf * 2);

  const gap = radius * 0.018;
  // Both arcs share one letter height, set by the longer of the two lines.
  const { size } = fitToArc(doc, TOP_TEXT, radius * BAND_CENTRE, TOP_SPAN, gap);

  const topSpan = struckRingText(doc, TOP_TEXT, cx, cy, radius, size, gap, 1);
  const bottomSpan = struckRingText(doc, BOTTOM_TEXT, cx, cy, radius, size, gap, -1);

  struckCentreName(doc, cx, cy, radius);

  // Two struck diamonds sit in the middle of the gaps between the two arcs.
  const halfGap = (360 - topSpan - bottomSpan) / 2;
  for (const angle of [topSpan / 2 + halfGap / 2, 360 - topSpan / 2 - halfGap / 2]) {
    const radians = (angle * Math.PI) / 180;
    const x = cx + radius * BAND_CENTRE * Math.sin(radians);
    const y = cy - radius * BAND_CENTRE * Math.cos(radians);
    doc.setFillColor(INK.highlight[0], INK.highlight[1], INK.highlight[2]);
    doc.circle(x + 0.07, y + 0.08, radius * 0.026, "F");
    doc.setFillColor(INK.engrave[0], INK.engrave[1], INK.engrave[2]);
    doc.circle(x, y, radius * 0.024, "F");
  }
}
