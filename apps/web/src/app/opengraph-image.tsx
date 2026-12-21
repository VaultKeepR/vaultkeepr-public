import { brandOpenGraphImage } from "@/lib/og-brand-image";

export const alt = "VaultKeepR";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  return brandOpenGraphImage();
}