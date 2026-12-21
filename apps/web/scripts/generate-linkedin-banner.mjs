import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const APP_NAME = "VaultKeepR";
const APP_SLOGAN = "The password manager that doesn't ask you to trust it.";
const TAGLINE = "Decentralized Zero-Knowledge Password & Passkey Management";

const FEATURE_PILLS = [
  { icon: "⬡", text: "Zero-Knowledge" },
  { icon: "⚡", text: "XChaCha20-Poly1305" },
  { icon: "◈", text: "IPFS Sync" },
  { icon: "⚿", text: "Wallet-Native" },
  { icon: "🛡", text: "100% Self-Custody" }
];

function escapeXml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generateTechParticles(w, h, count = 50) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    const x = (i * 181 + 31) % (w - 60) + 30;
    const y = (i * 113 + 19) % (h - 60) + 30;
    const r = (i % 5 === 0) ? 2.2 : (i % 3 === 0) ? 1.5 : 0.9;
    const opacity = (0.15 + (i % 6) * 0.12).toFixed(2);
    const color = (i % 4 === 0) ? "#ffffff" : (i % 3 === 0) ? "#ff4d63" : "#ff1e38";
    particles.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${opacity}"/>`);
    if (i % 7 === 0) {
      particles.push(`<path d="M${x - 3} ${y} H${x + 3} M${x} ${y - 3} V${y + 3}" stroke="#ff334b" stroke-width="0.8" opacity="0.25"/>`);
    }
  }
  return particles.join("\n");
}

function generatePerspectiveGrid(w, h, stepX = 55, stepY = 45) {
  const lines = [];
  for (let x = 0; x <= w; x += stepX) {
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="rgba(255,255,255,0.025)" stroke-width="1"/>`);
  }
  for (let y = 0; y <= h; y += stepY) {
    lines.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="rgba(255,255,255,0.025)" stroke-width="1"/>`);
  }
  return lines.join("\n");
}

function featurePillsSvg(startX, startY, pillH = 28, fs = 12) {
  let curX = startX;
  const padX = 13;
  const gap = 9;

  return FEATURE_PILLS.map((pill) => {
    const label = `${pill.icon}  ${pill.text}`;
    const textW = label.length * (fs * 0.58);
    const pillW = Math.round(textW + padX * 2);
    const rectX = curX;
    const textX = curX + pillW / 2;
    curX += pillW + gap;

    return `
    <g>
      <rect x="${rectX}" y="${startY}" width="${pillW}" height="${pillH}" rx="6" fill="rgba(20, 8, 11, 0.75)" stroke="rgba(255, 51, 75, 0.28)" stroke-width="1"/>
      <rect x="${rectX + 1}" y="${startY + 1}" width="${pillW - 2}" height="${pillH - 2}" rx="5" fill="none" stroke="rgba(255, 255, 255, 0.08)" stroke-width="1"/>
      <line x1="${rectX + 6}" y1="${startY + 1}" x2="${rectX + pillW - 6}" y2="${startY + 1}" stroke="rgba(255, 255, 255, 0.25)" stroke-width="1"/>
      <text x="${textX}" y="${startY + pillH / 2 + fs * 0.35}" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="${fs}" font-weight="600" fill="#f8ecec" text-anchor="middle" letter-spacing="0.01em">${escapeXml(label)}</text>
    </g>`;
  }).join("\n");
}

async function generate1584x396(logoData) {
  const W = 1584;
  const H = 396;
  const logoSize = 145;
  const logoX = 150;
  const logoY = Math.round((H - logoSize) / 2);
  const textX = logoX + logoSize + 40;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bgDarkLi" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">
      <stop offset="0%" stop-color="#030102"/>
      <stop offset="35%" stop-color="#0a0305"/>
      <stop offset="65%" stop-color="#140508"/>
      <stop offset="100%" stop-color="#040102"/>
    </linearGradient>

    <radialGradient id="nebulaTopLi" gradientUnits="userSpaceOnUse" cx="${W * 0.6}" cy="0" r="${W * 0.55}">
      <stop offset="0%" stop-color="#ff2640" stop-opacity="0.25"/>
      <stop offset="50%" stop-color="#990d1b" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>

    <linearGradient id="textGradLi" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="70%" stop-color="#fdf5f5"/>
      <stop offset="100%" stop-color="#e0cfd1"/>
    </linearGradient>

    <linearGradient id="laserGradLi" x1="0" y1="0" x2="${W}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff1e38" stop-opacity="0"/>
      <stop offset="25%" stop-color="#ff1e38" stop-opacity="0.6"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="75%" stop-color="#ff1e38" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#ff1e38" stop-opacity="0"/>
    </linearGradient>

    <radialGradient id="gridMaskLi" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="75%" stop-color="#ffffff" stop-opacity="0.4"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <mask id="maskGridLi">
      <rect width="${W}" height="${H}" fill="url(#gridMaskLi)"/>
    </mask>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bgDarkLi)"/>
  <rect width="${W}" height="${H}" fill="url(#nebulaTopLi)"/>

  <g mask="url(#maskGridLi)">
    ${generatePerspectiveGrid(W, H)}
  </g>

  <!-- HUD Data Ticks -->
  <g opacity="0.6">
    <line x1="40" y1="36" x2="120" y2="36" stroke="#ff334b" stroke-width="1.2"/>
    <line x1="40" y1="36" x2="40" y2="90" stroke="#ff334b" stroke-width="1.2"/>
    <text x="48" y="52" font-family="monospace" font-size="9" font-weight="700" fill="#ff4d63" letter-spacing="0.1em">SEC.AUDIT::VERIFIED</text>

    <line x1="${W - 140}" y1="36" x2="${W - 40}" y2="36" stroke="#ff334b" stroke-width="1.2"/>
    <line x1="${W - 40}" y1="36" x2="${W - 40}" y2="90" stroke="#ff334b" stroke-width="1.2"/>
    <text x="${W - 48}" y="52" font-family="monospace" font-size="9" font-weight="700" fill="#ff4d63" letter-spacing="0.1em" text-anchor="end">ARGON2ID · XCHACHA20</text>
  </g>

  <!-- Particles -->
  ${generateTechParticles(W, H, 48)}

  <!-- Double-Bezel Frame -->
  <rect x="16" y="16" width="${W - 32}" height="${H - 32}" rx="14" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
  <rect x="20" y="20" width="${W - 40}" height="${H - 40}" rx="10" fill="none" stroke="rgba(255,51,75,0.2)" stroke-width="1"/>
  <line x1="120" y1="16" x2="${W - 120}" y2="16" stroke="url(#laserGradLi)" stroke-width="2"/>

  <!-- Clean Official Brand Shield Graphic (No Muddy Circle) -->
  <g transform="translate(${logoX}, ${logoY})">
    <image href="${logoData}" x="0" y="0" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet"/>
  </g>

  <!-- Eyebrow Tag -->
  <g transform="translate(${textX}, 52)">
    <rect x="0" y="0" width="450" height="26" rx="13" fill="rgba(30, 8, 12, 0.85)" stroke="rgba(255, 51, 75, 0.5)" stroke-width="1"/>
    <circle cx="13" cy="13" r="3.5" fill="#ff2640"/>
    <circle cx="13" cy="13" r="6.5" fill="none" stroke="#ff2640" stroke-width="1" opacity="0.5"/>
    <text x="26" y="17" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10.5" font-weight="800" fill="#ff4d63" letter-spacing="0.16em">ZERO-KNOWLEDGE · PASSWORDS · DECENTRALIZED</text>
  </g>

  <!-- Typography -->
  <text x="${textX}" y="138" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="56" font-weight="900" letter-spacing="-0.04em" fill="url(#textGradLi)">${escapeXml(APP_NAME)}</text>
  <text x="${textX}" y="180" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="700" fill="#ff334b" letter-spacing="-0.01em">${escapeXml(APP_SLOGAN)}</text>
  <text x="${textX}" y="214" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="500" fill="#d4bebe">${escapeXml(TAGLINE)}</text>

  <!-- Feature Pills -->
  ${featurePillsSvg(textX, 246, 30, 12)}

  <!-- Status Pill -->
  <g transform="translate(${W - 440}, ${H - 56})">
    <rect x="0" y="0" width="390" height="30" rx="8" fill="rgba(18, 6, 9, 0.88)" stroke="rgba(255, 51, 75, 0.35)" stroke-width="1"/>
    <rect x="1" y="1" width="388" height="28" rx="7" fill="none" stroke="rgba(255, 255, 255, 0.08)" stroke-width="1"/>
    <circle cx="18" cy="15" r="4" fill="#00ff88"/>
    <circle cx="18" cy="15" r="7" fill="none" stroke="#00ff88" stroke-width="1" opacity="0.4"/>
    <text x="32" y="19" font-family="monospace" font-size="11.5" font-weight="700" fill="#f5e6e6" letter-spacing="0.06em">
      vaultkeepr.xyz <tspan fill="#ff334b">|</tspan> ENTERPRISE PASSKEY &amp; VAULT
    </text>
  </g>
</svg>`;

  const outPath = join(root, "public/logos/vaultkeepr-linkedin-banner.png");
  await sharp(Buffer.from(svg), { density: 144 }).png({ compressionLevel: 9 }).toFile(outPath);
  console.log("Wrote LinkedIn banner (1584x396):", outPath);
}

async function generate1128x191(logoData) {
  const W = 1128;
  const H = 191;
  const logoSize = 85;
  const logoX = 140;
  const logoY = Math.round((H - logoSize) / 2);
  const textX = logoX + logoSize + 25;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bgDarkLiSm" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">
      <stop offset="0%" stop-color="#030102"/>
      <stop offset="35%" stop-color="#0a0305"/>
      <stop offset="65%" stop-color="#140508"/>
      <stop offset="100%" stop-color="#040102"/>
    </linearGradient>

    <linearGradient id="textGradLiSm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e0cfd1"/>
    </linearGradient>

    <linearGradient id="laserGradLiSm" x1="0" y1="0" x2="${W}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff1e38" stop-opacity="0"/>
      <stop offset="25%" stop-color="#ff1e38" stop-opacity="0.6"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="75%" stop-color="#ff1e38" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#ff1e38" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bgDarkLiSm)"/>

  ${generateTechParticles(W, H, 24)}

  <!-- Double-Bezel Frame -->
  <rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="10" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
  <rect x="11" y="11" width="${W - 22}" height="${H - 22}" rx="7" fill="none" stroke="rgba(255,51,75,0.2)" stroke-width="1"/>
  <line x1="80" y1="8" x2="${W - 80}" y2="8" stroke="url(#laserGradLiSm)" stroke-width="1.5"/>

  <!-- Clean Official Brand Shield Graphic -->
  <g transform="translate(${logoX}, ${logoY})">
    <image href="${logoData}" x="0" y="0" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet"/>
  </g>

  <!-- Typography -->
  <text x="${textX}" y="58" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="34" font-weight="900" letter-spacing="-0.04em" fill="url(#textGradLiSm)">${escapeXml(APP_NAME)}</text>
  <text x="${textX}" y="88" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="700" fill="#ff334b" letter-spacing="-0.01em">${escapeXml(APP_SLOGAN)}</text>
  <text x="${textX}" y="114" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11.5" font-weight="500" fill="#d4bebe">${escapeXml(TAGLINE)}</text>

  <!-- Feature Pills -->
  ${featurePillsSvg(textX, 130, 24, 10)}

  <!-- Domain Tag -->
  <text x="${W - 24}" y="${H - 18}" font-family="monospace" font-size="10.5" font-weight="600" fill="#8a5c5c" letter-spacing="0.05em" text-anchor="end">vaultkeepr.xyz</text>
</svg>`;

  const outPath = join(root, "public/logos/vaultkeepr-linkedin-company-banner.png");
  await sharp(Buffer.from(svg), { density: 144 }).png({ compressionLevel: 9 }).toFile(outPath);
  console.log("Wrote LinkedIn Company banner (1128x191):", outPath);
}

async function main() {
  const pngBuf = await readFile(join(root, "public/logos/vaultkeepr-shield-og.png"));
  const logoB64 = pngBuf.toString("base64");
  const logoData = `data:image/png;base64,${logoB64}`;

  await generate1584x396(logoData);
  await generate1128x191(logoData);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
