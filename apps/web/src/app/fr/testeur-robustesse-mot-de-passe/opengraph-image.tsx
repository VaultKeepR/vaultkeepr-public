import { ogAlt, ogSize, ogContentType, OpenGraphImageFor, FR_COPY } from "@/app/password-strength-checker/og-brand";

export const alt = ogAlt;
export const size = ogSize;
export const contentType = ogContentType;

export default function OpenGraphImageFr() {
  return OpenGraphImageFor(FR_COPY);
}
