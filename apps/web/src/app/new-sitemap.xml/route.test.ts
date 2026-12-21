// new-sitemap.xml: blog entries of a confirmed translation pair carry the
// same reciprocal xhtml:link alternates as the page head; nothing else does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GET } from "@/app/new-sitemap.xml/route";
import { BLOG_TRANSLATION_PAIRS } from "@/lib/blogTranslations";

const ORIGIN = "https://vaultkeepr.xyz";

// Must mirror the acceptance control added by the seo review: no hreflang
// target may point at a URL the arbitration retires or defers.
const FORBIDDEN_SLUGS = [
  "gestionnaire-sans-email-2026",
  "gestionnaire-sans-email-ni-telephone",
  "no-email-password-manager-2026",
  "best-self-hosted-password-managers",
  "best-password-manager-without-email",
  "bitwarden-vs-vaultwarden-comparatif",
  "bitwarden-vs-vaultwarden",
  "post-quantum-password-manager",
  "gestionnaire-mots-de-passe-post-quantique"
];

let storeRoot: string;
let postsDir: string;

function writePost(slug: string, lang: "en" | "fr") {
  writeFileSync(join(postsDir, `${slug}.mdx`), [
    "---",
    `title: Post ${slug}`,
    "description: Fixture description",
    "date: 2026-03-20",
    `lang: ${lang}`,
    "---",
    "Fixture body.",
    ""
  ].join("\n"));
}

function urlBlock(xml: string, url: string): string {
  const blocks = xml.split("<url>").slice(1);
  const block = blocks.find((b) => b.includes(`<loc>${url}</loc>`));
  expect(block, `missing sitemap entry for ${url}`).toBeDefined();
  return block!;
}

function hreflangs(block: string): Record<string, string> {
  const links: Record<string, string> = {};
  for (const match of block.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)) {
    links[match[1]] = match[2];
  }
  return links;
}

beforeEach(() => {
  storeRoot = mkdtempSync(join(tmpdir(), "vk-blog-sitemap-"));
  postsDir = join(storeRoot, "posts");
  mkdirSync(postsDir);
  vi.stubEnv("BLOG_STORE_DIR", storeRoot);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(storeRoot, { recursive: true, force: true });
});

describe("new-sitemap.xml blog alternates", () => {
  it("declares reciprocal xhtml:link alternates on both sides of each pair", async () => {
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      writePost(pair.fr, "fr");
      writePost(pair.en, "en");
    }
    const xml = await (await GET()).text();
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      const expected = {
        "x-default": `${ORIGIN}/blog/${pair.en}`,
        en: `${ORIGIN}/blog/${pair.en}`,
        fr: `${ORIGIN}/blog/${pair.fr}`
      };
      for (const slug of [pair.fr, pair.en]) {
        expect(hreflangs(urlBlock(xml, `${ORIGIN}/blog/${slug}`))).toEqual(expected);
      }
    }
  });

  it("declares a self-referencing cluster on unpaired blog entries", async () => {
    writePost("meilleur-gestionnaire-sans-email", "fr");
    const xml = await (await GET()).text();
    expect(
      hreflangs(urlBlock(xml, `${ORIGIN}/blog/meilleur-gestionnaire-sans-email`))
    ).toEqual({
      "x-default": `${ORIGIN}/blog/meilleur-gestionnaire-sans-email`,
      fr: `${ORIGIN}/blog/meilleur-gestionnaire-sans-email`
    });
  });

  it("declares a cluster on every blog entry, paired or not", async () => {
    writePost("how-to-export-1password-vault", "en");
    writePost("meilleur-gestionnaire-sans-email", "fr");
    const xml = await (await GET()).text();
    for (const url of [
      `${ORIGIN}/blog/how-to-export-1password-vault`,
      `${ORIGIN}/blog/meilleur-gestionnaire-sans-email`
    ]) {
      const links = hreflangs(urlBlock(xml, url));
      expect(Object.keys(links).sort()).toEqual(["x-default", url.endsWith("vault") ? "en" : "fr"].sort());
      expect(links["x-default"]).toBe(url);
    }
  });

  it("never points an hreflang at a retired or deferred URL", async () => {
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      writePost(pair.fr, "fr");
      writePost(pair.en, "en");
    }
    const xml = await (await GET()).text();
    for (const match of xml.matchAll(/hreflang="[^"]+" href="([^"]+)"/g)) {
      for (const forbidden of FORBIDDEN_SLUGS) {
        expect(match[1]).not.toContain(forbidden);
      }
    }
  });

  it("never lists a retired (301) slug in the sitemap", async () => {
    writePost("gestionnaire-sans-email-2026", "fr");
    writePost("best-self-hosted-password-managers", "en");
    writePost("no-email-password-manager-2026", "en");
    writePost("meilleur-gestionnaire-sans-email", "fr");

    const xml = await (await GET()).text();

    expect(xml).toContain(`${ORIGIN}/blog/meilleur-gestionnaire-sans-email`);
    for (const retired of [
      "gestionnaire-sans-email-2026",
      "best-self-hosted-password-managers",
      "no-email-password-manager-2026"
    ]) {
      expect(xml).not.toContain(`${ORIGIN}/blog/${retired}`);
    }
  });
});
