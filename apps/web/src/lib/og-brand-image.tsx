import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

const OG_W = 1200;
const OG_H = 630;

const BG = "#1A120F";
const INK = "#F7F1EC";
const HOOK = "#C7B5AC";
const MUTED = "#9B887E";
const EMBER = "#e55757";
const BADGE_BORDER = "1px solid rgba(247,241,236,0.28)";

// Shared brand tokens for other OG builders (per-post blog cards).
export const OG_COLORS = { BG, INK, HOOK, MUTED, EMBER } as const;

const FONT_DIR = "src/lib/og-fonts";
const STORES_DIR = "public/logos/stores";

function resolveFile(dir: string, name: string): string {
  const a = join(process.cwd(), dir, name);
  if (existsSync(a)) return a;
  const b = join(process.cwd(), "apps", "web", dir, name);
  if (existsSync(b)) return b;
  return a;
}

type OgFontWeight = 400 | 500 | 700;

type LoadedImageFont = {
  name: string;
  data: Buffer;
  weight: OgFontWeight;
  style: "normal";
};

async function loadFont(
  file: string,
  weight: OgFontWeight,
  family: string,
): Promise<LoadedImageFont> {
  return {
    name: family,
    data: await readFile(resolveFile(FONT_DIR, file)),
    weight,
    style: "normal",
  };
}

export async function loadFonts(): Promise<LoadedImageFont[]> {
  return Promise.all([
    loadFont("DMSans-Regular.ttf", 400, "DM Sans"),
    loadFont("DMSans-Medium.ttf", 500, "DM Sans"),
    loadFont("DMSans-Bold.ttf", 700, "DM Sans"),
  ]);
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

function shieldGlyph(fill: string, size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><path d="M32 10L14 18v14c0 12 8 21 18 25 10-4 18-12 18-25V18L32 10z" fill="${fill}"/></svg>`;
}

export function footLogoDataUri(): string {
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

// Official-style store badge: black rounded chip, logo left, two text lines right.
// All four badges use the SAME composed style for perfect visual uniformity
// (official vendor badges have inconsistent internal padding/sizing).
const BADGE_H = 44;

function storeBadge(
  logo: string,
  eyebrow: string,
  name: string,
  scale: number,
  logoW: number,
  logoH: number,
) {
  const s = scale;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 11 * scale,
        height: BADGE_H * scale,
        background: "#000000",
        border: BADGE_BORDER,
        borderRadius: 9 * scale,
        padding: `0 ${17 * scale}px`,
      }}
    >
      <img
        src={logo}
        width={logoW * scale}
        height={logoH * scale}
        style={{ display: "flex" }}
      />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span
          style={{
            color: "rgba(255,255,255,0.72)",
            fontSize: 10.5 * scale,
            fontWeight: 500,
            letterSpacing: `${0.4 * scale}px`,
            display: "flex",
          }}
        >
          {eyebrow}
        </span>
        <span
          style={{
            color: "#ffffff",
            fontSize: 19 * scale,
            fontWeight: 700,
            lineHeight: 1.15,
            display: "flex",
          }}
        >
          {name}
        </span>
      </div>
    </div>
  );
}

export async function brandOpenGraphImage(scale = 1) {
  const S = scale;
  const px = (n: number) => Math.round(n * S);
  const fonts = await loadFonts();
  const footLogo = footLogoDataUri();

  // Three official logos, one uniform composed badge style.
  const [appleLogo, playLogo, chromeLogo] = await Promise.all([
    loadDataUri(STORES_DIR, "apple.svg"),
    loadDataUri(STORES_DIR, "play.svg"),
    loadDataUri(STORES_DIR, "chrome-icon.svg"),
  ]);

  return new ImageResponse(
    <div
      style={{
        position: "relative",
        width: px(OG_W),
        height: px(OG_H),
        display: "flex",
        background: BG,
        fontFamily: "DM Sans",
        overflow: "hidden",
      }}
    >
      {/* Content — centered */}
      <div
        style={{
          position: "absolute",
          top: px(56),
          left: px(60),
          right: px(60),
          height: px(380),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        <div
          style={{
            color: EMBER,
            fontSize: px(21),
            fontWeight: 700,
            letterSpacing: "5px",
            display: "flex",
          }}
        >
          ZERO-KNOWLEDGE PASSWORD MANAGER
        </div>

        <div
          style={{
            color: INK,
            fontSize: px(76),
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: `${-1 * S}px`,
            marginTop: px(24),
            display: "flex",
          }}
        >
          Your vault.{" "}
        </div>
        <div
          style={{
            color: EMBER,
            fontSize: px(76),
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: `${-1 * S}px`,
            display: "flex",
          }}
        >
          Your keys.
        </div>

        <div
          style={{
            color: HOOK,
            fontSize: px(30),
            lineHeight: 1.5,
            marginTop: px(26),
            maxWidth: px(940),
            display: "flex",
          }}
        >
          No email, no account, no tracking. Passwords, keys and secrets stay
          encrypted on your device, synced via IPFS.
        </div>
      </div>

      {/* Store badges — centered */}
      <div
        style={{
          position: "absolute",
          left: px(60),
          right: px(60),
          bottom: px(96),
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: px(18),
        }}
      >
        {storeBadge(appleLogo, "DOWNLOAD ON THE", "App Store", S, 20, 24)}
        {storeBadge(playLogo, "GET IT ON", "Google Play", S, 21, 22)}
        {storeBadge(
          chromeLogo,
          "AVAILABLE IN THE",
          "Chrome Web Store",
          S,
          24,
          24,
        )}
      </div>

      {/* Foot */}
      <div
        style={{
          position: "absolute",
          left: px(84),
          right: px(84),
          bottom: px(34),
          display: "flex",
          alignItems: "center",
          gap: px(16),
        }}
      >
        <img
          src={footLogo}
          width={px(30)}
          height={px(30)}
          style={{ display: "flex" }}
        />
        <span
          style={{
            color: INK,
            fontSize: px(24),
            fontWeight: 700,
            display: "flex",
          }}
        >
          VaultKeepR
        </span>
        <div
          style={{
            flex: 1,
            height: px(1),
            background: "rgba(247,241,236,0.12)",
            display: "flex",
          }}
        />
        <span
          style={{
            color: MUTED,
            fontSize: px(21),
            fontWeight: 500,
            display: "flex",
          }}
        >
          vaultkeepr.xyz
        </span>
      </div>
    </div>,
    {
      width: px(OG_W),
      height: px(OG_H),
      fonts,
    },
  );
}
