// Regenerates src/data/sitemap-lastmod.json from git history.
// Run locally before committing content changes:
//   SITEMAP_LASTMOD_GENERATE=1 npx vitest run src/lib/sitemapLastmod.generate.test.ts
// Skipped otherwise, so the normal test run never writes files.
import { it } from "vitest";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildSitemapEntries } from "./buildSitemap";

const enabled = process.env.SITEMAP_LASTMOD_GENERATE === "1";

it.skipIf(!enabled)("writes sitemap-lastmod.json from git", () => {
  const map: Record<string, string> = {};
  for (const e of buildSitemapEntries()) {
    if (!e.lastModified) continue;
    map[new URL(e.url).pathname] = new Date(e.lastModified).toISOString();
  }
  const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(join(process.cwd(), "src", "data", "sitemap-lastmod.json"), JSON.stringify(sorted, null, 2) + "\n");
});
