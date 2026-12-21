import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
globalThis.React = require("react");

const { ImageResponse } = require("next/og");
const sharp = require("sharp");

const root = join(import.meta.dirname, "..");
const FONT_DIR = join(root, "src/lib/og-fonts");
const LOGO_PATH = join(root, "public/logos/vaultkeepr-shield.svg");

const BG = "#0a0506";
const ACCENT = "#ff334b";
const MONO = "DM Mono";

async function loadFonts() {
  const files: Array<[string, 400 | 500 | 700, string]> = [
    ["DMSans-Regular.ttf", 400, "DM Sans"],
    ["DMSans-Medium.ttf", 500, "DM Sans"],
    ["DMSans-Bold.ttf", 700, "DM Sans"],
    ["DMMono-Regular.ttf", 400, "DM Mono"],
    ["DMMono-Medium.ttf", 500, "DM Mono"],
  ];
  return Promise.all(
    files.map(async ([file, weight, name]) => ({
      name,
      weight,
      style: "normal",
      data: await readFile(join(FONT_DIR, file)),
    }))
  );
}

async function loadLogoDataUri() {
  const svg = await readFile(LOGO_PATH, "utf-8");
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

async function renderBrandOg() {
  const { brandOpenGraphImage } = await import("@/lib/og-brand-image");
  const res = await brandOpenGraphImage(2);
  return Buffer.from(await res.arrayBuffer());
}

type LoadedFont = Awaited<ReturnType<typeof loadFonts>>[number];

async function renderSmallSquare(logo: string, fonts: LoadedFont[]) {
  const el = (
    <div
      style={{
        width: 1200,
        height: 1200,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: BG,
        fontFamily: "DM Sans",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 200,
          top: 200,
          width: 800,
          height: 800,
          borderRadius: 400,
          background: "radial-gradient(circle, rgba(230,25,53,0.18) 0%, rgba(230,25,53,0.0) 62%)",
          display: "flex",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 60,
          right: 60,
          bottom: 60,
          borderRadius: 40,
          border: "2px solid rgba(255,255,255,0.07)",
          display: "flex",
        }}
      />
      <img src={logo} width={192} height={192} style={{ borderRadius: 43, marginBottom: 52 }} />
      <div style={{ display: "flex", fontSize: 130, fontWeight: 700, lineHeight: 1, letterSpacing: "-0.03em", color: "#ffffff" }}>
        VaultKeepR
      </div>
      <div style={{ marginTop: 40, display: "flex", alignItems: "center" }}>
        <span style={{ fontSize: 40, fontWeight: 500, color: "rgba(255,255,255,0.92)", display: "flex" }}>Decentralized.</span>
        <div style={{ width: 10, height: 10, borderRadius: 5, background: ACCENT, margin: "0 24px", display: "flex" }} />
        <span style={{ fontSize: 40, fontWeight: 500, color: "rgba(255,255,255,0.92)", display: "flex" }}>Private.</span>
        <div style={{ width: 10, height: 10, borderRadius: 5, background: ACCENT, margin: "0 24px", display: "flex" }} />
        <span style={{ fontSize: 40, fontWeight: 700, color: ACCENT, display: "flex" }}>Yours.</span>
      </div>
      <div style={{ marginTop: 56, display: "flex", alignItems: "center", gap: 20 }}>
        <div style={{ width: 12, height: 12, borderRadius: 6, background: ACCENT, display: "flex" }} />
        <span style={{ fontFamily: MONO, fontSize: 28, fontWeight: 500, color: "rgba(255,255,255,0.85)", letterSpacing: "0.05em", display: "flex" }}>
          vaultkeepr.xyz
        </span>
      </div>
    </div>
  );
  const res = new ImageResponse(el, { width: 1200, height: 1200, fonts });
  const buf = Buffer.from(await res.arrayBuffer());
  return sharp(buf).resize(600, 600).png({ compressionLevel: 9 }).toBuffer();
}

async function main() {
  const [fonts, logo] = await Promise.all([loadFonts(), loadLogoDataUri()]);

  const og2x = await renderBrandOg();
  const og = await sharp(og2x).resize(1200, 630).png({ compressionLevel: 9 }).toBuffer();

  const outOg = join(root, "public/logos/vaultkeepr-og-image.png");
  const outLarge = join(root, "public/logos/vaultkeepr-twitter-large.png");
  const outSmall = join(root, "public/logos/vaultkeepr-twitter-small.png");

  await writeFile(outOg, og);
  await writeFile(outLarge, og);
  await writeFile(outSmall, await renderSmallSquare(logo, fonts));

  console.log("Wrote:", outOg);
  console.log("Wrote:", outLarge);
  console.log("Wrote:", outSmall);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
