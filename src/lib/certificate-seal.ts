import type { jsPDF } from "jspdf";
import sealEmblem from "@/assets/ngabo-certificate-seal.png?inline";

// The gold seal printed on every certificate: an embossed coin with the NGABO
// emblem in a white medallion and "Graduated and Certificated" running around
// the ring. Everything except the emblem is vector, so the seal stays crisp at
// print resolution and needs no extra image files in the PDF.

type Rgb = [number, number, number];

const PALETTE = {
  edge: [122, 88, 16] as Rgb,
  rim: [233, 196, 96] as Rgb,
  rimShadow: [168, 124, 26] as Rgb,
  rimLight: [249, 233, 176] as Rgb,
  bandOuter: [201, 160, 64] as Rgb,
  bandInner: [242, 217, 146] as Rgb,
  engrave: [146, 106, 20] as Rgb,
  engraveLight: [255, 243, 198] as Rgb,
  ringText: [255, 242, 200] as Rgb,
  ringTextShadow: [118, 84, 12] as Rgb,
  medallionRim: [170, 128, 30] as Rgb,
  medallionRing: [240, 212, 136] as Rgb,
};

const SEAL_TEXT = "GRADUATED AND CERTIFICATED";
const PT_TO_MM = 25.4 / 72;

function mix(from: Rgb, to: Rgb, t: number): Rgb {
  return [
    Math.round(from[0] + (to[0] - from[0]) * t),
    Math.round(from[1] + (to[1] - from[1]) * t),
    Math.round(from[2] + (to[2] - from[2]) * t),
  ];
}

// jsPDF has no gradients, so a soft radial sheen is painted as a stack of thin
// rings that fade from one gold to the next.
function sheen(
  doc: jsPDF,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  from: Rgb,
  to: Rgb,
  steps = 26,
) {
  for (let step = 0; step < steps; step += 1) {
    const [r, g, b] = mix(from, to, step / (steps - 1));
    doc.setFillColor(r, g, b);
    doc.circle(cx, cy, outer + (inner - outer) * (step / (steps - 1)), "F");
  }
}

// Letters are placed one by one on a circle, each rotated to sit tangentially,
// so the phrase reads clockwise around the top of the seal.
function arcText(
  doc: jsPDF,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  fontSize: number,
  color: Rgb,
  spacing: number,
) {
  doc.setFont("times", "bold");
  doc.setFontSize(fontSize);
  doc.setTextColor(color[0], color[1], color[2]);

  const chars = Array.from(text);
  const advances = chars.map(
    (char) => doc.getStringUnitWidth(char) * fontSize * PT_TO_MM + spacing,
  );
  const totalAngle = ((advances.reduce((sum, width) => sum + width, 0) / radius) * 180) / Math.PI;

  let angle = 90 + totalAngle / 2;
  chars.forEach((char, index) => {
    const step = (((advances[index] ?? 0) / radius) * 180) / Math.PI;
    const middle = angle - step / 2;
    const radians = (middle * Math.PI) / 180;
    if (char.trim()) {
      doc.text(char, cx + radius * Math.cos(radians), cy - radius * Math.sin(radians), {
        angle: middle - 90,
        align: "center",
      });
    }
    angle -= step;
  });

  return totalAngle;
}

function star(doc: jsPDF, cx: number, cy: number, radius: number, color: Rgb) {
  const points: Array<[number, number]> = [];
  for (let index = 0; index < 10; index += 1) {
    const pointRadius = index % 2 === 0 ? radius : radius * 0.44;
    const radians = (-90 + (index * 180) / 5) * (Math.PI / 180);
    points.push([
      cx + pointRadius * Math.cos(radians),
      cy + pointRadius * Math.sin(radians),
    ]);
  }
  const deltas = points.slice(1).map((point, index) => {
    const previous = points[index] as [number, number];
    return [point[0] - previous[0], point[1] - previous[1]];
  });
  doc.setFillColor(color[0], color[1], color[2]);
  const start = points[0] as [number, number];
  doc.lines(deltas, start[0], start[1], [1, 1], "F", true);
}

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  // Soft shadow so the seal reads as pressed onto the paper.
  for (let step = 5; step >= 1; step -= 1) {
    const [r, g, b] = mix([241, 236, 222], [209, 199, 173], (5 - step) / 4);
    doc.setFillColor(r, g, b);
    doc.circle(cx + 0.5, cy + 0.7, radius + step * 0.22, "F");
  }

  // Raised outer edge of the coin.
  doc.setFillColor(PALETTE.edge[0], PALETTE.edge[1], PALETTE.edge[2]);
  doc.circle(cx, cy, radius, "F");
  doc.setFillColor(PALETTE.rim[0], PALETTE.rim[1], PALETTE.rim[2]);
  doc.circle(cx, cy, radius - 0.4, "F");
  doc.setFillColor(PALETTE.rimShadow[0], PALETTE.rimShadow[1], PALETTE.rimShadow[2]);
  doc.circle(cx, cy, radius - 1.5, "F");
  doc.setFillColor(PALETTE.rimLight[0], PALETTE.rimLight[1], PALETTE.rimLight[2]);
  doc.circle(cx, cy, radius - 1.85, "F");

  // Recessed band that carries the ring text.
  const bandInner = radius - 4.9;
  sheen(doc, cx, cy, radius - 1.85, bandInner, PALETTE.bandOuter, PALETTE.bandInner);

  // Engraved groove where the band meets the medallion.
  doc.setDrawColor(PALETTE.engrave[0], PALETTE.engrave[1], PALETTE.engrave[2]);
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, bandInner, "S");
  doc.setDrawColor(
    PALETTE.engraveLight[0],
    PALETTE.engraveLight[1],
    PALETTE.engraveLight[2],
  );
  doc.setLineWidth(0.22);
  doc.circle(cx, cy, bandInner - 0.42, "S");

  // Ring text, with a darker pass behind it so the letters read as embossed.
  const textRadius = (radius - 1.85 + bandInner) / 2 - 0.7;
  arcText(doc, SEAL_TEXT, cx, cy + 0.14, textRadius + 0.16, 6.6, PALETTE.ringTextShadow, 0.5);
  const span = arcText(doc, SEAL_TEXT, cx, cy, textRadius, 6.6, PALETTE.ringText, 0.5);

  // Small ornaments close the ring text and fill the base of the seal.
  const ornamentRadius = textRadius - 0.35;
  [90 + span / 2, 90 - span / 2].forEach((angle) => {
    const radians = (angle * Math.PI) / 180;
    doc.setFillColor(PALETTE.ringTextShadow[0], PALETTE.ringTextShadow[1], PALETTE.ringTextShadow[2]);
    doc.circle(
      cx + ornamentRadius * Math.cos(radians),
      cy - ornamentRadius * Math.sin(radians) + 0.12,
      0.7,
      "F",
    );
    doc.setFillColor(PALETTE.ringText[0], PALETTE.ringText[1], PALETTE.ringText[2]);
    doc.circle(
      cx + ornamentRadius * Math.cos(radians),
      cy - ornamentRadius * Math.sin(radians),
      0.62,
      "F",
    );
  });
  star(doc, cx, cy + textRadius, 1.15, PALETTE.ringTextShadow);
  star(doc, cx, cy + textRadius - 0.1, 1.05, PALETTE.ringText);

  // White medallion holding the emblem.
  const medallion = radius - 5.6;
  doc.setFillColor(255, 255, 255);
  doc.circle(cx, cy, medallion, "F");
  doc.setDrawColor(PALETTE.medallionRim[0], PALETTE.medallionRim[1], PALETTE.medallionRim[2]);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, medallion, "S");
  doc.setDrawColor(
    PALETTE.medallionRing[0],
    PALETTE.medallionRing[1],
    PALETTE.medallionRing[2],
  );
  doc.setLineWidth(0.28);
  doc.circle(cx, cy, medallion - 0.85, "S");

  // The emblem file already has transparent corners, so it drops straight into
  // the round medallion without a clipping path. It is kept well inside the
  // medallion so the arch of the mark never crowds the gold rim.
  const emblem = medallion - 4;
  doc.addImage(sealEmblem, "PNG", cx - emblem, cy - emblem, emblem * 2, emblem * 2);
}
