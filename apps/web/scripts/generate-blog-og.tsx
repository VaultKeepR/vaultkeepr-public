import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

// Ponytail: Reuse the existing generator logic. No new architecture.
const require = createRequire(import.meta.url);
globalThis.React = require("react");
const { ImageResponse } = require("next/og");
const sharp = require("sharp");
const OG_W = 1200;
const OG_H = 630;
const BG = "#1A120F";
const INK = "#F7F1EC";
const HOOK = "#C7B5AC";
const MUTED = "#9B887E";
const EMBER = "#E36A64";

const POSTS_DIR = "content/blog";
const OUT_DIR = "public/og";

// Simple parser for frontmatter to extract the title and description.
function parseFrontmatter(raw: string) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return {};
  const lines = fm[1].split("\n");
  const result: Record<string, string> = {};
  for (const line of lines) {
    const match = line.match(/^(\w+):\s*"?(.*?)"?$/);
    if (match) result[match[1]] = match[2];
  }
  return result;
}

// Minimal layout to match the brand
function PostOgImage({ title, date }: { title: string; date: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: BG,
        padding: "40px",
      }}
    >
      <div style={{ fontSize: 24, color: MUTED, display: "flex" }}>
        {new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
      </div>
      <div
        style={{
          fontSize: 60,
          fontWeight: 700,
          color: INK,
          lineHeight: 1.2,
          display: "flex",
          marginBottom: "20px",
        }}
      >
        {title}
      </div>
      <div style={{ fontSize: 20, color: EMBER, display: "flex" }}>
        vaultkeepr.xyz/blog
      </div>
    </div>
  );
}

async function main() {
  const files = readdirSync(POSTS_DIR).filter((f) => f.endsWith(".mdx"));
  console.log(`Generating OG images for ${files.length} posts...`);

  for (const file of files) {
    const raw = readFileSync(join(POSTS_DIR, file), "utf-8");
    const meta = parseFrontmatter(raw);
    if (!meta.title) {
      console.warn(`Skipping ${file}: no title found`);
      continue;
    }

    // Render the HTML/JSX element to a buffer using Satori (via ImageResponse)
    // Note: ImageResponse returns a Response, we need the ArrayBuffer.
    const response = new ImageResponse(
      <PostOgImage title={meta.title} date={meta.date || new Date().toISOString()} />,
      { width: OG_W, height: OG_H }
    );
    const buffer = await response.arrayBuffer();

    // Convert to optimized PNG
    const png = await sharp(buffer)
      .png({ compressionLevel: 9 })
      .toBuffer();

    const outPath = join(OUT_DIR, `${file.replace(".mdx", "")}.png`);
    await sharp(png).toFile(outPath);
    console.log(`Generated: ${outPath}`);
  }
  console.log("Done.");
}

main().catch(console.error);
