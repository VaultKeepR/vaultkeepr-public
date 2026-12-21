import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
globalThis.React = require("react");
import { ImageResponse } from "next/og";
import sharp from "sharp";

const ROOT = join(import.meta.dirname, "..");

const BG = "#1A120F";
const INK = "#F7F1EC";
const HOOK = "#C7B5AC";
const MUTED = "#9B887E";
const EMBER = "#E36A64";
const BADGE_BORDER = "1px solid rgba(247,241,236,0.28)";

const FONT_DIR = "src/lib/og-fonts";
const STORES_DIR = "public/logos/stores";

// Logical design canvas: 680x340 (2:1). Rendered at 2x then downscaled for crisp text.
const W = 680;
const H = 340;
const R = 2;
const px = (n: number) => Math.round(n * R);

function resolveFile(dir: string, name: string): string {
  const a = join(process.cwd(), dir, name);
  if (existsSync(a)) return a;
  const b = join(process.cwd(), "apps", "web", dir, name);
  if (existsSync(b)) return b;
  return a;
}

async function loadFont(file: string, weight: 400 | 500 | 700, family: string) {
  return {
    name: family,
    data: await readFile(resolveFile(FONT_DIR, file)),
    weight,
    style: "normal" as const,
  };
}

async function loadDataUri(dir: string, name: string): Promise<string> {
  const data = await readFile(resolveFile(dir, name));
  const ext = name.split(".").pop() ?? "png";
  const mime = ext === "svg" ? "image/svg+xml" : `image/${ext}`;
  return `data:${mime};base64,${data.toString("base64")}`;
}

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function shieldGlyph(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 10L14 18v14c0 12 8 21 18 25 10-4 18-12 18-25V18L32 10z" fill="${fill}"/></svg>`;
}

function footLogoDataUri(): string {
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
      <defs><linearGradient id="vkg-logo" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="hsl(8, 65%, 62%)"/>
        <stop offset="100%" stop-color="hsl(8, 55%, 48%)"/>
      </linearGradient></defs>
      <rect width="64" height="64" rx="16" fill="url(#vkg-logo)"/>
      <path d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z" stroke="white" stroke-width="2.5" stroke-linejoin="round" fill="none"/>
      <circle cx="32" cy="30" r="5" stroke="white" stroke-width="2.5" fill="none"/>
      <path d="M32 35v8" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
  );
}

const BADGE_H = 25;

function storeBadge(
  logo: string,
  eyebrow: string,
  name: string,
  logoW: number,
  logoH: number,
) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: px(6),
        height: px(BADGE_H),
        background: "#000000",
        border: BADGE_BORDER,
        borderRadius: px(5),
        padding: `0 ${px(10)}px`,
      }}
    >
      <img src={logo} width={px(logoW)} height={px(logoH)} style={{ display: "flex" }} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ color: "rgba(255,255,255,0.72)", fontSize: px(6), fontWeight: 500, letterSpacing: px(0.2), display: "flex" }}>
          {eyebrow}
        </span>
        <span style={{ color: "#ffffff", fontSize: px(11), fontWeight: 700, lineHeight: 1.15, display: "flex" }}>
          {name}
        </span>
      </div>
    </div>
  );
}

async function main() {
  const [fonts, appleLogo, playLogo, chromeLogo, footLogo] = await Promise.all([
    Promise.all([
      loadFont("DMSans-Regular.ttf", 400, "DM Sans"),
      loadFont("DMSans-Medium.ttf", 500, "DM Sans"),
      loadFont("DMSans-Bold.ttf", 700, "DM Sans"),
    ]),
    loadDataUri(STORES_DIR, "apple.svg"),
    loadDataUri(STORES_DIR, "play.svg"),
    loadDataUri(STORES_DIR, "chrome-icon.svg"),
    Promise.resolve(footLogoDataUri()),
  ]);

  const shieldA = svgDataUri(shieldGlyph("rgba(227,106,100,0.5)"));
  const shieldB = svgDataUri(shieldGlyph("rgba(227,106,100,0.4)"));
  const shieldC = svgDataUri(shieldGlyph("rgba(227,106,100,0.35)"));

  const el = (
    <div
      style={{
        position: "relative",
        width: px(W),
        height: px(H),
        display: "flex",
        background: BG,
        fontFamily: "DM Sans",
        overflow: "hidden",
      }}
    >
      {/* Embers */}
      <div
        style={{
          position: "absolute",
          left: px(-91),
          top: px(-147),
          width: px(363),
          height: px(363),
          borderRadius: px(182),
          background: "radial-gradient(circle, rgba(227,106,100,0.20), transparent 65%)",
          display: "flex",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: px(-79),
          bottom: px(-125),
          width: px(318),
          height: px(318),
          borderRadius: px(159),
          background: "radial-gradient(circle, rgba(217,92,80,0.16), transparent 68%)",
          display: "flex",
        }}
      />

      {/* Floating shields */}
      <img src={shieldA} width={px(16)} height={px(16)} style={{ position: "absolute", top: px(57), right: px(68), opacity: 0.6, display: "flex" }} />
      <img src={shieldB} width={px(11)} height={px(11)} style={{ position: "absolute", bottom: px(102), left: px(26), opacity: 0.4, display: "flex" }} />
      <img src={shieldC} width={px(9)} height={px(9)} style={{ position: "absolute", top: px(40), left: px(340), opacity: 0.3, display: "flex" }} />

      {/* Content — centered */}
      <div
        style={{
          position: "absolute",
          top: px(32),
          left: px(34),
          right: px(34),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        <div style={{ color: EMBER, fontSize: px(12), fontWeight: 700, letterSpacing: px(2.8), display: "flex" }}>
          ZERO-KNOWLEDGE PASSWORD MANAGER
        </div>

        <div style={{ color: INK, fontSize: px(43), fontWeight: 700, lineHeight: 1.1, letterSpacing: px(-0.6), marginTop: px(14), display: "flex" }}>
          Your vault.{" "}
        </div>
        <div style={{ color: EMBER, fontSize: px(43), fontWeight: 700, lineHeight: 1.1, letterSpacing: px(-0.6), display: "flex" }}>
          Your keys.
        </div>

        <div style={{ color: HOOK, fontSize: px(17), lineHeight: 1.5, marginTop: px(15), maxWidth: px(533), display: "flex" }}>
          No email, no account, no tracking. Passwords, keys and secrets stay encrypted on your device, synced via IPFS.
        </div>
      </div>

      {/* Store badges — centered */}
      <div
        style={{
          position: "absolute",
          left: px(34),
          right: px(34),
          bottom: px(54),
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: px(10),
        }}
      >
        {storeBadge(appleLogo, "DOWNLOAD ON THE", "App Store", 11, 14)}
        {storeBadge(playLogo, "GET IT ON", "Google Play", 12, 12)}
        {storeBadge(chromeLogo, "AVAILABLE IN THE", "Chrome Web Store", 14, 14)}
      </div>

      {/* Foot */}
      <div
        style={{
          position: "absolute",
          left: px(48),
          right: px(48),
          bottom: px(19),
          display: "flex",
          alignItems: "center",
          gap: px(9),
        }}
      >
        <img src={footLogo} width={px(17)} height={px(17)} style={{ display: "flex" }} />
        <span style={{ color: INK, fontSize: px(14), fontWeight: 700, display: "flex" }}>VaultKeepR</span>
        <div style={{ flex: 1, height: px(1), background: "rgba(247,241,236,0.12)", display: "flex" }} />
        <span style={{ color: MUTED, fontSize: px(12), fontWeight: 500, display: "flex" }}>vaultkeepr.xyz</span>
      </div>
    </div>
  );

  const res = new ImageResponse(el, {
    width: px(W),
    height: px(H),
    fonts,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const out = await sharp(buf).resize(W, H).png({ compressionLevel: 9 }).toBuffer();

  const outPath = join(ROOT, "public/logos/vaultkeepr-hero-680x340.png");
  await writeFile(outPath, out);
  console.log("Wrote:", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
