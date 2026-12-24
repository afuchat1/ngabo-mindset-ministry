import type { jsPDF } from "jspdf";
import sealImage from "@/assets/ngabo-certificate-seal.jpg?inline";

// The official gold seal printed on every certificate: the organisation's own
// embossed metal seal with "GRADUATED AND CERTIFICATED" around the top,
// "OFFICIAL SEAL" around the bottom and the NGABO monogram struck in the middle.
// It is one image, so the lettering can never wrap, drift or change size
// between certificates.

// The image is square and the seal is centred in it: the seal's outer radius is
// this share of the image's half width (the rest is the certificate's paper
// colour and the seal's own shadow, which makes the corners invisible on the page).
const SEAL_RATIO = 465 / 500;

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  const half = radius / SEAL_RATIO;
  doc.addImage(sealImage, "JPEG", cx - half, cy - half, half * 2, half * 2);
}
