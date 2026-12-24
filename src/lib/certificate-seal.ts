import type { jsPDF } from "jspdf";
import sealImage from "@/assets/ngabo-certificate-seal.jpg?inline";

// The official gold seal printed on every certificate: scalloped foil rim, ring
// of beads, "NGABO (MMA) NETWORK & MINISTRIES" around the top, "OFFICIAL SEAL"
// around the bottom and the NGABO monogram struck in the middle of the field.
// It is one image, so the lettering can never wrap, drift or change size
// between certificates.

// The image is square and the seal is centred in it: the seal's outer radius is
// this share of the image's half width (the rest is the certificate's paper
// colour, which makes the corners invisible on the page).
const SEAL_RATIO = 690 / 700;

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  const half = radius / SEAL_RATIO;
  doc.addImage(sealImage, "JPEG", cx - half, cy - half, half * 2, half * 2);
}
