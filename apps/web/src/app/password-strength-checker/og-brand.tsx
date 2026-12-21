import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const ogAlt = "Password Strength Checker | VaultKeepR";
export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

const W = 1200;
const H = 630;

const FONT_REL = "public/fonts";

async function loadDmSans(): Promise<Array<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }>> {
  const out: Array<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }> = [];
  for (const [file, weight] of [["dmsans-og-400.woff", 400], ["dmsans-og-700.woff", 700]] as const) {
    const candidates = [
      join(process.cwd(), FONT_REL, file),
      join(process.cwd(), "apps", "web", FONT_REL, file)
    ];
    for (const p of candidates) {
      if (existsSync(p)) {
        out.push({ name: "DM Sans", data: await readFile(p), weight, style: "normal" });
        break;
      }
    }
  }
  return out;
}

const WARM_BG =
  "radial-gradient(ellipse 55% 60% at 82% 8%, rgba(229,87,87,0.10) 0%, transparent 55%)," +
  "radial-gradient(ellipse 50% 55% at 8% 95%, rgba(160,50,40,0.10) 0%, transparent 55%)," +
  "linear-gradient(165deg, #120C0A 0%, #17100D 45%, #1A1210 68%, #0C0807 100%)";

const PARTICLES: Array<[number, number]> = [
  [1040, 90], [180, 120], [620, 70], [1120, 340], [90, 420], [930, 55], [360, 90], [1080, 520], [70, 560], [540, 105]
];

export interface OgCopy {
  eyebrow: string;
  titlePlain: string;
  titleAccent: string;
  titleTail: string;
  hook: string;
  chips: string[];
}

export const EN_COPY: OgCopy = {
  eyebrow: "PASSWORD ENTROPY CHECKER",
  titlePlain: "Measure the\u00A0",
  titleAccent: "real strength\u00A0",
  titleTail: "of your passwords.",
  hook: "Dictionary words, keyboard walks, repeated blocks: the penalties real cracking tools exploit, computed in your browser. Nothing is sent, logged, or stored.",
  chips: ["entropy bits", "EFF dictionary", "crack time", "works offline"]
};

export const FR_COPY: OgCopy = {
  eyebrow: "TESTEUR D'ENTROPIE",
  titlePlain: "Mesurez la\u00A0",
  titleAccent: "force réelle\u00A0",
  titleTail: "de vos mots de passe.",
  hook: "Mots de dictionnaire, séquences de clavier, blocs répétés : les pénalités qu'exploitent les vrais outils de craquage, calculées dans votre navigateur. Rien n'est envoyé ni stocké.",
  chips: ["bits d'entropie", "dictionnaire EFF", "temps de cassage", "hors ligne"]
};

export async function OpenGraphImageFor(copy: OgCopy) {
  const fonts = await loadDmSans();

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          width: W,
          height: H,
          display: "flex",
          flexDirection: "column",
          background: WARM_BG,
          fontFamily: "'DM Sans', sans-serif",
          padding: "58px 72px 46px",
          overflow: "hidden"
        }}>
        {PARTICLES.map(([x, y], i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: i % 3 === 0 ? 5 : 3,
              height: i % 3 === 0 ? 6 : 4,
              borderRadius: 3,
              background: i % 2 === 0 ? "rgba(229,87,87,0.35)" : "rgba(255,255,255,0.12)",
              display: "flex"
            }} />
        ))}

        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: "#E57373",
            letterSpacing: 7,
            textTransform: "uppercase",
            display: "flex"
          }}>
          {copy.eyebrow}
        </div>

        <div
          style={{
            marginTop: 26,
            fontSize: 58,
            fontWeight: 700,
            lineHeight: 1.14,
            letterSpacing: "-0.02em",
            color: "#F5EFE8",
            display: "flex",
            flexWrap: "wrap",
            maxWidth: 1020
          }}>
          <span style={{ display: "flex" }}>{copy.titlePlain}</span>
          <span style={{ display: "flex", color: "#E57373" }}>{copy.titleAccent}</span>
          <span style={{ display: "flex" }}>{copy.titleTail}</span>
        </div>

        <div
          style={{
            marginTop: 26,
            fontSize: 25,
            lineHeight: 1.5,
            color: "#B8A8A0",
            maxWidth: 980,
            display: "flex"
          }}>
          {copy.hook}
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ display: "flex", gap: 16, marginTop: 20 }}>
          {copy.chips.map((chip) => (
            <div
              key={chip}
              style={{
                display: "flex",
                alignItems: "center",
                padding: "12px 28px",
                borderRadius: 9999,
                border: "1px solid rgba(255,255,255,0.14)",
                color: "#EFE6E2",
                fontSize: 22,
                fontWeight: 700
              }}>
              {chip}
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 34,
            paddingTop: 24,
            borderTop: "1px solid rgba(255,255,255,0.08)",
            display: "flex",
            alignItems: "center",
            gap: 16
          }}>
          <svg width="40" height="40" viewBox="0 0 64 64" fill="none" style={{ display: "flex" }}>
            <defs>
              <linearGradient id="vkg-sh" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#E57373" />
                <stop offset="100%" stopColor="#B83A3A" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="14" fill="url(#vkg-sh)" />
            <path d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z" stroke="white" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
            <circle cx="32" cy="30" r="5" stroke="white" strokeWidth="2.5" fill="none" />
            <path d="M32 35v8" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <span style={{ fontSize: 26, fontWeight: 700, color: "#F5EFE8", display: "flex" }}>
            VaultKeepR
          </span>
          <div
            style={{
              flex: 1,
              height: 1,
              background: "rgba(255,255,255,0.10)",
              marginLeft: 18,
              marginRight: 18,
              display: "flex"
            }} />
          <span style={{ fontSize: 22, color: "#8A756E", display: "flex" }}>
            vaultkeepr.xyz
          </span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts }
  );
}
