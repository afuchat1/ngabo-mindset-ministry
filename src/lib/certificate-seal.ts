import type { jsPDF } from "jspdf";
import sealMark from "@/assets/ngabo-seal-mark.png?inline";

// The gold seal printed on every certificate: a scalloped, faceted metal seal
// with the NGABO name mark struck into a gold field. Everything except the mark
// is vector, so the seal stays crisp at print resolution and carries no white
// medallion or ring text.

type Rgb = [number, number, number];
type Point = [number, number];

const GOLD = {
  shadow: [96, 66, 12] as Rgb,
  deep: [124, 89, 20] as Rgb,
  dark: [158, 117, 32] as Rgb,
  mid: [199, 158, 62] as Rgb,
  light: [232, 201, 122] as Rgb,
  high: [252, 235, 176] as Rgb,
};

const LOBES = 30;
// Light falls from the upper left, so lobes there read bright and the lower
// right of the seal falls into shadow.
const LIGHT: Point = [-0.7071, -0.7071];

function mix(from: Rgb, to: Rgb, t: number): Rgb {
  return [
    Math.round(from[0] + (to[0] - from[0]) * t),
    Math.round(from[1] + (to[1] - from[1]) * t),
    Math.round(from[2] + (to[2] - from[2]) * t),
  ];
}

// A three stop ramp gives the metal a bright top, a mid gold and a deep edge
// instead of the flat single tone a plain fill would leave.
function metal(t: number): Rgb {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped < 0.5
    ? mix(GOLD.deep, GOLD.mid, clamped * 2)
    : mix(GOLD.mid, GOLD.high, (clamped - 0.5) * 2);
}

function fillPolygon(doc: jsPDF, points: Point[], color: Rgb) {
  if (points.length < 3) return;
  const [startX, startY] = points[0] as Point;
  const deltas = points.slice(1).map((point, index) => {
    const previous = points[index] as Point;
    return [point[0] - previous[0], point[1] - previous[1]] as Point;
  });
  doc.setFillColor(color[0], color[1], color[2]);
  doc.lines(deltas, startX, startY, [1, 1], "F", true);
}

function rosettePoint(cx: number, cy: number, radius: number, depth: number, angle: number): Point {
  const scallop = radius - depth * (0.5 + 0.5 * Math.cos(LOBES * angle));
  return [cx + scallop * Math.cos(angle), cy + scallop * Math.sin(angle)];
}

function rosetteRing(cx: number, cy: number, radius: number, depth: number, samples = LOBES * 12): Point[] {
  const points: Point[] = [];
  for (let index = 0; index < samples; index += 1) {
    points.push(rosettePoint(cx, cy, radius, depth, (index / samples) * Math.PI * 2));
  }
  return points;
}

// jsPDF has no gradients, so soft shading is painted as a stack of thin rings.
function sheen(doc: jsPDF, cx: number, cy: number, outer: number, inner: number, from: Rgb, to: Rgb, steps = 30) {
  for (let step = 0; step < steps; step += 1) {
    const [r, g, b] = mix(from, to, step / (steps - 1));
    doc.setFillColor(r, g, b);
    doc.circle(cx, cy, outer + (inner - outer) * (step / (steps - 1)), "F");
  }
}

function stroke(doc: jsPDF, from: Point, to: Point, color: Rgb, width: number) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(width);
  doc.line(from[0], from[1], to[0], to[1]);
}

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  const depth = radius * 0.052;
  const valley = radius - depth;
  const beadRing = valley - 0.95;
  const bandInner = valley - 2.9;
  const field = valley - 4.5;

  // Soft shadow so the seal reads as pressed onto the paper.
  for (let step = 6; step >= 1; step -= 1) {
    const [r, g, b] = mix([243, 239, 228], [206, 197, 176], (6 - step) / 5);
    doc.setFillColor(r, g, b);
    doc.circle(cx + 0.45, cy + 0.65, radius + step * 0.2, "F");
  }

  // Dark struck edge under the scallops.
  fillPolygon(doc, rosetteRing(cx, cy, radius + 0.25, depth), GOLD.shadow);
  fillPolygon(doc, rosetteRing(cx, cy, radius, depth), GOLD.dark);

  // Each lobe is a facet lit from the upper left, which gives the rim its
  // designed, engraved edge instead of a flat circle.
  const step = (Math.PI * 2) / LOBES;
  for (let lobe = 0; lobe < LOBES; lobe += 1) {
    const angle = (lobe + 0.5) * step;
    const facing = Math.cos(angle) * LIGHT[0] + Math.sin(angle) * LIGHT[1];
    const points: Point[] = [rosettePoint(cx, cy, radius, depth, angle)];
    for (let sample = 0; sample <= 6; sample += 1) {
      points.push(rosettePoint(cx, cy, radius, depth, angle - step / 2 + (step * sample) / 6));
    }
    for (let sample = 6; sample >= 0; sample -= 1) {
      const inner = angle - step / 2 + (step * sample) / 6;
      points.push([
        cx + (valley - 0.35) * Math.cos(inner),
        cy + (valley - 0.35) * Math.sin(inner),
      ]);
    }
    fillPolygon(doc, points, metal(0.5 + 0.5 * facing));
  }

  // Engraved lines: a dark groove between lobes and a bright cut along each one.
  for (let lobe = 0; lobe < LOBES; lobe += 1) {
    const boundary = lobe * step;
    stroke(
      doc,
      [cx + (valley - 0.3) * Math.cos(boundary), cy + (valley - 0.3) * Math.sin(boundary)],
      [cx + (radius - 0.15) * Math.cos(boundary), cy + (radius - 0.15) * Math.sin(boundary)],
      GOLD.shadow,
      0.18,
    );
    const centre = boundary + step / 2;
    stroke(
      doc,
      [cx + (valley - 0.3) * Math.cos(centre), cy + (valley - 0.3) * Math.sin(centre)],
      [cx + (radius - 0.35) * Math.cos(centre), cy + (radius - 0.35) * Math.sin(centre)],
      GOLD.high,
      0.16,
    );
  }

  // Smooth polished band under the scallops.
  sheen(doc, cx, cy, valley - 0.3, bandInner, GOLD.light, GOLD.dark);

  // Beaded ring, a classic seal detail, each bead lit and shadowed.
  const beads = 54;
  for (let bead = 0; bead < beads; bead += 1) {
    const angle = (bead / beads) * Math.PI * 2;
    const bx = cx + beadRing * Math.cos(angle);
    const by = cy + beadRing * Math.sin(angle);
    doc.setFillColor(GOLD.shadow[0], GOLD.shadow[1], GOLD.shadow[2]);
    doc.circle(bx + 0.09, by + 0.11, 0.3, "F");
    const facing = Math.cos(angle) * LIGHT[0] + Math.sin(angle) * LIGHT[1];
    const [r, g, b] = metal(0.55 + 0.45 * facing);
    doc.setFillColor(r, g, b);
    doc.circle(bx, by, 0.26, "F");
  }

  // Recessed band between the beads and the gold field.
  sheen(doc, cx, cy, bandInner, field + 0.6, GOLD.dark, GOLD.mid, 14);
  doc.setDrawColor(GOLD.shadow[0], GOLD.shadow[1], GOLD.shadow[2]);
  doc.setLineWidth(0.26);
  doc.circle(cx, cy, bandInner, "S");
  doc.setDrawColor(GOLD.high[0], GOLD.high[1], GOLD.high[2]);
  doc.setLineWidth(0.2);
  doc.circle(cx, cy, bandInner - 0.45, "S");

  // Gold field that holds the name mark: no white anywhere on the seal. The
  // bright core sits up and to the left of centre so the metal catches light.
  sheen(doc, cx, cy, field, field * 0.62, GOLD.mid, GOLD.light, 12);
  const lightOffset = field * 0.22;
  sheen(doc, cx - lightOffset, cy - lightOffset, field * 0.55, field * 0.1, GOLD.light, GOLD.high, 20);
  doc.setDrawColor(GOLD.shadow[0], GOLD.shadow[1], GOLD.shadow[2]);
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, field, "S");
  doc.setDrawColor(GOLD.light[0], GOLD.light[1], GOLD.light[2]);
  doc.setLineWidth(0.18);
  doc.circle(cx, cy, field - 0.75, "S");

  // The NGABO name mark, keyed onto transparency so only the lettering shows.
  const markWidth = field * 1.34;
  const markHeight = (markWidth * 158) / 235;
  doc.addImage(sealMark, "PNG", cx - markWidth / 2, cy - markHeight / 2, markWidth, markHeight);
}
