import sharp from "sharp";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const svg = join(root, "public/logos/vaultkeepr-shield.svg");
const outOg = join(root, "public/logos/vaultkeepr-shield-og.png");
const outIcon = join(root, "public/icon.png");

await sharp(svg, { density: 300 }).resize(512, 512).png({ compressionLevel: 9 }).toFile(outOg);
await sharp(svg, { density: 300 }).resize(512, 512).png({ compressionLevel: 9 }).toFile(outIcon);

console.log("Wrote high-res logo PNGs:", outOg, outIcon);
