// <html lang> contract for blog articles: both languages share /blog/<slug>,
// so the document language comes from the post frontmatter (forwarded by the
// middleware as x-blog-slug), never from the pathname locale. A client-side
// document.documentElement.lang patch is forbidden: crawlers never run it.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const request = vi.hoisted(() => ({
  values: {} as Record<string, string>,
  reads: vi.fn()
}));
vi.mock("next/headers", () => ({
  headers: async () => {
    request.reads();
    return new Headers(request.values);
  }
}));
vi.mock("next/font/google", () => ({
  DM_Sans: () => ({ variable: "--font-dm-sans" })
}));
// The app's Vitest prefix alias otherwise points this subpath at index.ts/fr.
// Keep the actual package dictionary; only adapt module resolution for tests.
vi.mock("@vaultkeepr/i18n/fr", async () => {
  const { fr } = await import("@vaultkeepr/i18n");
  return { fr };
});

let storeRoot: string;

beforeAll(() => {
  storeRoot = mkdtempSync(join(tmpdir(), "vk-blog-document-lang-"));
  // blogStore resolves managed posts under <BLOG_STORE_DIR>/posts.
  mkdirSync(join(storeRoot, "posts"));
  writeFileSync(join(storeRoot, "posts", "argon2id-explique.mdx"), [
    "---",
    "title: Argon2id expliqué",
    "description: D",
    "date: 2026-03-20",
    "lang: fr",
    "---",
    "body",
    ""
  ].join("\n"));
  writeFileSync(join(storeRoot, "posts", "argon2id-key-derivation.mdx"), [
    "---",
    "title: Argon2id key derivation",
    "description: D",
    "date: 2026-03-20",
    "lang: en",
    "---",
    "body",
    ""
  ].join("\n"));
});

afterAll(() => rmSync(storeRoot, { recursive: true, force: true }));

beforeEach(() => {
  vi.resetModules();
  request.values = {};
  request.reads.mockClear();
  vi.stubEnv("BLOG_STORE_DIR", storeRoot);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://vaultkeepr.xyz");
});

afterEach(() => vi.unstubAllEnvs());

async function htmlLang(headers: Record<string, string>): Promise<string> {
  request.values = headers;
  request.reads.mockClear();
  const { default: RootLayout } = await import("@/app/layout");
  const root = await (RootLayout({ children: null }) as unknown as Promise<React.ReactElement>);
  expect(request.reads).toHaveBeenCalledOnce();
  return (root.props as { lang: string }).lang;
}

describe("<html lang> for /blog/<slug> articles", () => {
  it("takes the document language from the post frontmatter, not the pathname locale", async () => {
    // /blog/argon2id-explique has no /fr prefix, so the middleware's x-locale
    // says "en": the article's frontmatter lang must win.
    expect(await htmlLang({
      "x-locale": "en",
      "x-blog-slug": "argon2id-explique",
      "x-nonce": "test-csp-nonce"
    })).toBe("fr");
  });

  it("keeps English articles in English whatever the pathname locale says", async () => {
    expect(await htmlLang({
      "x-locale": "fr",
      "x-blog-slug": "argon2id-key-derivation",
      "x-nonce": "test-csp-nonce"
    })).toBe("en");
  });

  it("falls back to x-locale when the article does not exist", async () => {
    expect(await htmlLang({
      "x-locale": "fr",
      "x-blog-slug": "slug-qui-nexiste-pas",
      "x-nonce": "test-csp-nonce"
    })).toBe("fr");
  });

  it("stays on x-locale for every non-article route", async () => {
    expect(await htmlLang({ "x-locale": "fr", "x-nonce": "test-csp-nonce" })).toBe("fr");
    expect(await htmlLang({ "x-locale": "en", "x-nonce": "test-csp-nonce" })).toBe("en");
    expect(await htmlLang({ "x-locale": "en", "x-blog-slug": "", "x-nonce": "test-csp-nonce" }))
      .toBe("en");
  });
});
