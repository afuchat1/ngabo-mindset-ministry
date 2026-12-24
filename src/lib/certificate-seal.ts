import type { jsPDF } from "jspdf";
import sealImage from "@/assets/ngabo-certificate-seal.jpg?inline";

// The official gold seal printed on every certificate, used exactly as the
// organisation's own seal: scalloped foil rim, beaded ring, "NGABO (MMA)
// NETWORK & MINISTRIES" around the top, "OFFICIAL SEAL" around the bottom and
// the NGABO name struck in the middle of the field. It is drawn as one image,
// so the lettering can never wrap, drift or change size between certificates.

// The image is square with the seal filling it: the seal's radius is this share
// of the image's half width.
const SEAL_RATIO = 713 / 717;

export function drawCertificateSeal(doc: jsPDF, cx: number, cy: number, radius: number) {
  const half = radius / SEAL_RATIO;
  doc.addImage(sealImage, "JPEG", cx - half, cy - half, half * 2, half * 2);
}
