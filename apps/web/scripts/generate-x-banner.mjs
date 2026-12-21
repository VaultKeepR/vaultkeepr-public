import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const W = 1500;
const H = 500;

const APP_NAME = "VaultKeepR";
const APP_SLOGAN = "The password manager that doesn't ask you to trust it.";
const TAGLINE = "No email · No master password · Zero tracking · 100% Decentralized";

const FEATURE_PILLS = [
  { icon: "⬡", text: "XChaCha20-Poly1305" },
  { icon: "⚡", text: "Argon2id" },
  { icon: "◈", text: "IPFS Sync" },
  { icon: "⚿", text: "Wallet-Native Keys" },
  { icon: "🛡", text: "100% Self-Custody" }
];

function escapeXml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generateTechParticles() {
  const particles = [];
  for (let i = 0; i < 70; i++) {
    const x = (i * 197 + 43) % (W - 140) + 70;
    const y = (i * 127 + 29) % (H - 140) + 70;
    const r = (i % 5 === 0) ? 2.2 : (i % 3 === 0) ? 1.6 : 1.0;
    const opacity = (0.15 + (i % 7) * 0.10).toFixed(2);
    const color = (i % 4 === 0) ? "#ffffff" : (i % 3 === 0) ? "#ff4d63" : "#ff1e38";
    particles.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${opacity}"/>`);

    if (i % 9 === 0) {
      particles.push(`
        <path d="M${x - 4} ${y} H${x + 4} M${x} ${y - 4} V${y + 4}" stroke="#ff334b" stroke-width="0.8" opacity="0.25"/>
      `);
    }
  }
  return particles.join("\n");
}

function generatePerspectiveGrid() {
  const lines = [];
  for (let x = 0; x <= W; x += 60) {
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="rgba(255,255,255,0.025)" stroke-width="1"/>`);
  }
  for (let y = 0; y <= H; y += 50) {
    lines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="rgba(255,255,255,0.025)" stroke-width="1"/>`);
  }
  return lines.join("\n");
}

function featurePillsSvg(startX, startY) {
  let curX = startX;
  const pillH = 34;
  const fs = 12.5;
  const padX = 13;
  const gap = 10;

  return FEATURE_PILLS.map((pill) => {
    const label = `${pill.icon}  ${pill.text}`;
    const textW = label.length * 7.5;
    const pillW = Math.round(textW + padX * 2);
    const rectX = curX;
    const textX = curX + pillW / 2;
    curX += pillW + gap;

    return `
    <g>
      <!-- Glass card backing -->
      <rect x="${rectX}" y="${startY}" width="${pillW}" height="${pillH}" rx="8" fill="rgba(20, 8, 11, 0.75)" stroke="rgba(255, 51, 75, 0.28)" stroke-width="1"/>
      <rect x="${rectX + 1}" y="${startY + 1}" width="${pillW - 2}" height="${pillH - 2}" rx="7" fill="none" stroke="rgba(255, 255, 255, 0.08)" stroke-width="1"/>
      <line x1="${rectX + 8}" y1="${startY + 1}" x2="${rectX + pillW - 8}" y2="${startY + 1}" stroke="rgba(255, 255, 255, 0.25)" stroke-width="1"/>
      <text x="${textX}" y="${startY + 22}" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="${fs}" font-weight="600" fill="#f8ecec" text-anchor="middle" letter-spacing="0.02em">${escapeXml(label)}</text>
    </g>`;
  }).join("\n");
}

async function main() {
  const pngBuf = await readFile(join(root, "public/logos/vaultkeepr-shield-og.png"));
  const logoB64 = pngBuf.toString("base64");
  const logoData = `data:image/png;base64,${logoB64}`;

  const logoX = 175;
  const logoY = 145;
  const logoSize = 180;
  const textX = 415;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <!-- Background Gradient -->
    <linearGradient id="bgDark" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">
      <stop offset="0%" stop-color="#030102"/>
      <stop offset="30%" stop-color="#0a0305"/>
      <stop offset="60%" stop-color="#140508"/>
      <stop offset="100%" stop-color="#040102"/>
    </linearGradient>

    <!-- Subtle Ambient Nebula Lighting -->
    <radialGradient id="nebulaTop" gradientUnits="userSpaceOnUse" cx="${W * 0.6}" cy="0" r="${W * 0.55}">
      <stop offset="0%" stop-color="#ff2640" stop-opacity="0.25"/>
      <stop offset="50%" stop-color="#990d1b" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <radialGradient id="nebulaBottom" gradientUnits="userSpaceOnUse" cx="${W}" cy="${H}" r="${W * 0.45}">
      <stop offset="0%" stop-color="#d91428" stop-opacity="0.22"/>
      <stop offset="60%" stop-color="#66050e" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <!-- Wordmark Metallic Gradient -->
    <linearGradient id="textGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="70%" stop-color="#fdf5f5"/>
      <stop offset="100%" stop-color="#e0cfd1"/>
    </linearGradient>

    <!-- Laser Line -->
    <linearGradient id="laserGrad" x1="0" y1="0" x2="${W}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff1e38" stop-opacity="0"/>
      <stop offset="25%" stop-color="#ff1e38" stop-opacity="0.6"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="75%" stop-color="#ff1e38" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#ff1e38" stop-opacity="0"/>
    </linearGradient>

    <!-- Grid Fade Mask -->
    <radialGradient id="gridMask" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="70%" stop-color="#ffffff" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <mask id="maskGrid">
      <rect width="${W}" height="${H}" fill="url(#gridMask)"/>
    </mask>
  </defs>

  <!-- 1. Background Layers -->
  <rect width="${W}" height="${H}" fill="url(#bgDark)"/>
  <rect width="${W}" height="${H}" fill="url(#nebulaTop)"/>
  <rect width="${W}" height="${H}" fill="url(#nebulaBottom)"/>

  <!-- 2. Cyber Grid (Masked) -->
  <g mask="url(#maskGrid)">
    ${generatePerspectiveGrid()}
  </g>

  <!-- 3. Tech HUD Lines & Crosshairs -->
  <g opacity="0.6">
    <line x1="50" y1="46" x2="140" y2="46" stroke="#ff334b" stroke-width="1.5"/>
    <line x1="50" y1="46" x2="50" y2="100" stroke="#ff334b" stroke-width="1.5"/>
    <text x="58" y="66" font-family="monospace" font-size="9.5" font-weight="700" fill="#ff4d63" letter-spacing="0.1em">SYS.PROTOCOL // V2.6</text>
    <text x="58" y="80" font-family="monospace" font-size="8.5" font-weight="500" fill="#a36069">NODE::IPFS-ACTIVE</text>

    <!-- Top-Right Tech HUD data -->
    <line x1="${W - 190}" y1="46" x2="${W - 50}" y2="46" stroke="#ff334b" stroke-width="1.5"/>
    <line x1="${W - 50}" y1="46" x2="${W - 50}" y2="100" stroke="#ff334b" stroke-width="1.5"/>
    <text x="${W - 58}" y="66" font-family="monospace" font-size="9.5" font-weight="700" fill="#ff4d63" letter-spacing="0.1em" text-anchor="end">ARGON2ID · MEM_64MB</text>
    <text x="${W - 58}" y="80" font-family="monospace" font-size="8.5" font-weight="500" fill="#a36069" text-anchor="end">XCHACHA20-POLY1305</text>
  </g>

  <!-- 4. Glowing Tech Particles & Starfield -->
  ${generateTechParticles()}

  <!-- 5. Double-Bezel Precision Frame -->
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="16" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
  <rect x="28" y="28" width="${W - 56}" height="${H - 56}" rx="12" fill="none" stroke="rgba(255,51,75,0.2)" stroke-width="1"/>
  <line x1="140" y1="24" x2="${W - 140}" y2="24" stroke="url(#laserGrad)" stroke-width="2"/>

  <!-- 6. Official VaultKeepR Brand Shield Graphic (Clean, Luminous, No Muddy Circle) -->
  <g transform="translate(${logoX}, ${logoY})">
    <image href="${logoData}" x="0" y="0" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet"/>
  </g>

  <!-- 7. Eyebrow Tag Pill -->
  <g transform="translate(${textX}, 84)">
    <rect x="0" y="0" width="455" height="30" rx="15" fill="rgba(30, 8, 12, 0.85)" stroke="rgba(255, 51, 75, 0.5)" stroke-width="1.2"/>
    <circle cx="16" cy="15" r="4.5" fill="#ff2640"/>
    <circle cx="16" cy="15" r="8" fill="none" stroke="#ff2640" stroke-width="1" opacity="0.5"/>
    <text x="32" y="20" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="800" fill="#ff4d63" letter-spacing="0.18em">ZERO-KNOWLEDGE · PASSWORDS · DECENTRALIZED</text>
  </g>

  <!-- 8. Main Wordmark & Branding -->
  <text x="${textX}" y="186" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="70" font-weight="900" letter-spacing="-0.04em" fill="url(#textGrad)">${escapeXml(APP_NAME)}</text>

  <text x="${textX}" y="234" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="24" font-weight="700" fill="#ff334b" letter-spacing="-0.01em">${escapeXml(APP_SLOGAN)}</text>

  <text x="${textX}" y="272" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16.5" font-weight="500" fill="#d4bebe" letter-spacing="0.01em">${escapeXml(TAGLINE)}</text>

  <!-- 9. Feature Badges -->
  ${featurePillsSvg(textX, 312)}

  <!-- 10. Bottom Right Web3 Status Marker -->
  <g transform="translate(${W - 440}, ${H - 66})">
    <rect x="0" y="0" width="380" height="32" rx="8" fill="rgba(18, 6, 9, 0.88)" stroke="rgba(255, 51, 75, 0.35)" stroke-width="1"/>
    <rect x="1" y="1" width="378" height="30" rx="7" fill="none" stroke="rgba(255, 255, 255, 0.08)" stroke-width="1"/>

    <circle cx="18" cy="16" r="4" fill="#00ff88"/>
    <circle cx="18" cy="16" r="7" fill="none" stroke="#00ff88" stroke-width="1" opacity="0.4"/>

    <text x="32" y="21" font-family="monospace" font-size="11.5" font-weight="700" fill="#f5e6e6" letter-spacing="0.05em">
      vaultkeepr.xyz <tspan fill="#ff334b">|</tspan> OPEN-SOURCE &amp; AUDITABLE
    </text>
  </g>
</svg>`;

  const outPath = join(root, "public/logos/vaultkeepr-x-banner.png");
  await sharp(Buffer.from(svg), { density: 144 })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  console.log("Wrote high-end X banner (1500x500):", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
