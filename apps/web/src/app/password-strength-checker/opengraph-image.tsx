import { ogAlt, ogSize, ogContentType, OpenGraphImageFor, EN_COPY } from "./og-brand";

export const alt = ogAlt;
export const size = ogSize;
export const contentType = ogContentType;

export default function OpenGraphImage() {
  return OpenGraphImageFor(EN_COPY);
}
