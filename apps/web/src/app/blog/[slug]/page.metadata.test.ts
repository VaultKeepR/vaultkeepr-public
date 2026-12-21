// generateMetadata of /blog/<slug>: reciprocal hreflang alternates on the
// confirmed translation pairs, and a self-referencing solo cluster on every
// other article (never a guessed French twin: /fr/blog/<slug> answers 308).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateMetadata } from "@/app/blog/[slug]/page";
import { BLOG_TRANSLATION_PAIRS } from "@/lib/blogTranslations";

const ORIGIN = "https://vaultkeepr.xyz";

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

beforeEach(() => {
  storeRoot = mkdtempSync(join(tmpdir(), "vk-blog-metadata-"));
  // blogStore resolves managed posts under <BLOG_STORE_DIR>/posts.
  postsDir = join(storeRoot, "posts");
  mkdirSync(postsDir);
  vi.stubEnv("BLOG_STORE_DIR", storeRoot);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(storeRoot, { recursive: true, force: true });
});

async function metadataFor(slug: string) {
  return generateMetadata({ params: Promise.resolve({ slug }) });
}

describe("blog article metadata hreflang", () => {
  it("emits the reciprocal fr/en/x-default cluster on both sides of every confirmed pair", async () => {
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      writePost(pair.fr, "fr");
      writePost(pair.en, "en");
    }
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      const expected = {
        "x-default": `${ORIGIN}/blog/${pair.en}`,
        en: `${ORIGIN}/blog/${pair.en}`,
        fr: `${ORIGIN}/blog/${pair.fr}`
      };
      for (const slug of [pair.fr, pair.en]) {
        const metadata = await metadataFor(slug);
        expect(metadata.alternates?.languages).toEqual(expected);
        expect(metadata.alternates?.canonical).toBe(`/blog/${slug}`);
      }
    }
  });

  it("emits a self-referencing solo cluster on an unpaired article", async () => {
    writePost("meilleur-gestionnaire-sans-email", "fr");
    writePost("password-manager-without-email-or-phone", "en");
    for (const [slug, lang] of [
      ["meilleur-gestionnaire-sans-email", "fr"],
      ["password-manager-without-email-or-phone", "en"]
    ] as const) {
      const metadata = await metadataFor(slug);
      expect(metadata.alternates?.languages).toEqual({
        "x-default": `${ORIGIN}/blog/${slug}`,
        [lang]: `${ORIGIN}/blog/${slug}`
      });
      expect(metadata.alternates?.canonical).toBe(`/blog/${slug}`);
    }
  });

  it("emits only a solo cluster when the partner side is missing from the store", async () => {
    const [pair] = BLOG_TRANSLATION_PAIRS;
    writePost(pair.fr, "fr");
    const metadata = await metadataFor(pair.fr);
    expect(metadata.alternates?.languages).toEqual({
      "x-default": `${ORIGIN}/blog/${pair.fr}`,
      fr: `${ORIGIN}/blog/${pair.fr}`
    });
  });

  it("emits only a solo cluster when a side's frontmatter lang contradicts the registry", async () => {
    const [pair] = BLOG_TRANSLATION_PAIRS;
    writePost(pair.fr, "en");
    writePost(pair.en, "en");
    const metadata = await metadataFor(pair.en);
    expect(metadata.alternates?.languages).toEqual({
      "x-default": `${ORIGIN}/blog/${pair.en}`,
      en: `${ORIGIN}/blog/${pair.en}`
    });
  });

  it("keeps og:locale driven by the post frontmatter lang", async () => {
    const [pair] = BLOG_TRANSLATION_PAIRS;
    writePost(pair.fr, "fr");
    writePost(pair.en, "en");
    expect((await metadataFor(pair.fr)).openGraph?.locale).toBe("fr_FR");
    expect((await metadataFor(pair.en)).openGraph?.locale).toBe("en_US");
  });
});
