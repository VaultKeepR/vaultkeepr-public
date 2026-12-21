// Generates brand-style OG covers (kicker + two-tone title + description + footer)
// for posts in content/blog that have no cover yet. Run: node scripts/generate-post-cover.mjs [slug ...]
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = require(join(import.meta.dirname, "..", "..", "..", "node_modules", "sharp"));

const POSTS_DIR = join(import.meta.dirname, "..", "content", "blog");
const OUT_DIR = join(POSTS_DIR, "images");

// balanced wrap: split into n lines of similar width, avoids bad breaks
function wrapBalanced(text, max) {
  const words = text.split(/\s+/);
  const n = Math.ceil(text.length / max);
  const target = text.length / n;
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (cur && lines.length < n - 1 && (cur + " " + w).length > target) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

function escapeXml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// frontmatter values stay raw (no quotes), same convention as generate-blog-og.tsx
function parseFrontmatter(raw) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return {};
  const result = {};
  for (const line of fm[1].split("\n")) {
    const m = line.match(/^(\w+):\s*"?(.*?)"?$/);
    if (m) result[m[1]] = m[2];
  }
  return result;
}

function makeSvg({ kicker, title, description }) {
  // title: white lines except last one in accent (old cover style)
  // max 3 title lines: longer titles rewrap evenly and shrink to keep clear of subtitle/footer
  let lines0 = wrapBalanced(title, 34);
  if (lines0.length > 3) lines0 = wrapBalanced(title, Math.ceil(title.length / 3) + 2);
  const titleSize = Math.min(76, lines0.length >= 3 ? 64 : 999, Math.floor(1100 / Math.max(...lines0.map((l) => l.length)) * 1.9));
  const lines = lines0;
  const titleLines = lines.map((l, i) =>
    `<text x="600" y="${210 + i * (titleSize + 10)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${titleSize}" font-weight="700" fill="${i === lines.length - 1 ? "#E8695A" : "#F7F1F1"}">${escapeXml(l)}</text>`
  );
  const subtitleY = 210 + lines.length * (titleSize + 10) + 50;
  const subLines = wrapBalanced(description, 62);
  if (subLines.length > 2) subLines.length = 2, (subLines[1] = subLines[1].replace(/\s+\S*$/, "") + "…");
  const subtitle = subLines
    .map((l, i) => `<text x="600" y="${subtitleY + i * 40}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="28" fill="#C7B5AC">${escapeXml(l)}</text>`)
    .join("\n");
  const footerY = 630 - 92;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#1C1412"/>
  <text x="600" y="120" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="8" fill="#E8695A">${escapeXml(kicker)}</text>
  ${titleLines.join("\n")}
  ${subtitle}
  <g transform="translate(470 ${footerY})">
    <rect x="0" y="0" width="52" height="52" rx="12" fill="#E8695A"/>
    <g transform="translate(8 8) scale(0.5625)" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z"/>
      <circle cx="32" cy="30" r="5"/>
      <path d="M32 35v8"/>
    </g>
    <text x="70" y="36" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" fill="#F7F1F1">VaultKeepR</text>
  </g>
</svg>`;
}

async function main() {
  const args = process.argv.slice(2);
  const slugs = args.length
    ? args
    : readdirSync(POSTS_DIR)
        .filter((f) => f.endsWith(".mdx"))
        .map((f) => f.replace(/\.mdx$/, ""))
        .filter((slug) => {
          const fm = parseFrontmatter(readFileSync(join(POSTS_DIR, `${slug}.mdx`), "utf8"));
          return !fm.cover; // only posts without a cover
        });
  let ok = 0;
  for (const slug of slugs) {
    const fm = parseFrontmatter(readFileSync(join(POSTS_DIR, `${slug}.mdx`), "utf8"));
    if (!fm.title || !fm.description) {
      console.error(`SKIP ${slug}: missing title/description`);
      continue;
    }
    const tags = (fm.tags ?? "").replace(/[\[\]"']/g, "").split(",").map((t) => t.trim()).filter(Boolean);
    const kicker = tags.length ? tags[0].toUpperCase() : "VAULTKEEPR BLOG";
    const svg = makeSvg({ kicker, title: fm.title, description: fm.description });
    const out = join(OUT_DIR, `${slug}-cover.png`);
    const buf = await sharp(Buffer.from(svg), { density: 144 }).resize(1200).png().toBuffer();
    writeFileSync(out, buf);
    ok++;
    console.log(`ok ${slug}`);
  }
  console.log(`Done: ${ok}/${slugs.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
