import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
globalThis.React = require("react");

const root = join(import.meta.dirname, "..");
const OUT_DIR = process.env.OG_OUT_DIR ?? join(root, ".og-preview");

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const { listManagedSlugs } = await import("@/lib/blogStore");
  const PostOg = (await import("@/app/blog/[slug]/opengraph-image")).default;

  const slugs = listManagedSlugs();
  console.log(`Rendering ${slugs.length} post OG images to ${OUT_DIR}`);

  let ok = 0;
  const failures: string[] = [];
  for (const slug of slugs) {
    try {
      const res = await PostOg({ params: Promise.resolve({ slug }) });
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(join(OUT_DIR, `${slug}.png`), buf);
      ok++;
      console.log(`ok ${slug} (${buf.length} bytes)`);
    } catch (e) {
      failures.push(slug);
      console.error(`FAIL ${slug}: ${(e as Error).message}`);
    }
  }
  console.log(`Done: ${ok}/${slugs.length} rendered${failures.length ? `, failures: ${failures.join(", ")}` : ""}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
