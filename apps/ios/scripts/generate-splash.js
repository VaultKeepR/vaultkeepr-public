const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
const outPath = path.join(root, "assets/splash-icon.png");

const width = 1000;
const height = 1000;
const shieldSize = 250;

const svgString = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <g transform="translate(${(width - shieldSize) / 2}, ${(height - shieldSize) / 2 - 80}) scale(${shieldSize / 64})">
    <defs>
      <linearGradient id="vkg-sh" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="hsl(0, 55%, 58%)"/>
        <stop offset="100%" stop-color="hsl(0, 50%, 42%)"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="14" fill="url(#vkg-sh)"/>
    <path d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z" stroke="white" stroke-width="2.5" stroke-linejoin="round" fill="none"/>
    <circle cx="32" cy="30" r="5" stroke="white" stroke-width="2.5" fill="none"/>
    <path d="M32 35v8" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
  </g>
  
  <text x="50%" y="${height / 2 + 100}" font-family="Arial, Helvetica, sans-serif" font-size="52" font-weight="bold" fill="#ffffff" text-anchor="middle" letter-spacing="-1">
    VaultKeepR
  </text>
  
  <text x="50%" y="${height / 2 + 155}" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="500" fill="#9ca3af" text-anchor="middle" letter-spacing="1">
    Decentralized. Private. Yours.
  </text>
</svg>
`;

sharp(Buffer.from(svgString)).
png().
toFile(outPath).
then(() => console.log("Splash Screen généré :", outPath)).
catch((e) => {
  console.error(e);
  process.exit(1);
});