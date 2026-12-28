import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import { chromium, type Browser } from "@playwright/test";
import { renderBlogMarkdown } from "@/lib/blogRender";

// Real Chromium geometry check for the prose ordered lists. The earlier
// `display: grid` rule put each inline child (strong, a, code, text run) in
// its own 34px cell, so tight lists wrapped one word per line. This test keeps
// /security, tight blog lists, loose lists (<li><p>) and nested lists flowing
// inline at desktop and mobile widths with no horizontal overflow.
vi.mock("next/headers", () => ({
  headers: async () => ({ get: () => undefined })
}));
vi.mock("@/components/landing/LandingHeader", () => ({ LandingHeader: () => null }));
vi.mock("@/components/landing/LandingFooter", () => ({ LandingFooter: () => null }));
vi.mock("@/components/site/RevealRuntime", () => ({ RevealRuntime: () => null }));
vi.mock("@/components/site/Toc", () => ({ Toc: () => null }));

import SecurityPage from "@/app/security/page";

const require = createRequire(import.meta.url);
const TIGHT_MARKDOWN =
  "1. **Intake.** Send reports to [security@example.com](mailto:security@example.com) or read the [guide](/security) with `SECURITY.md`.\n" +
  "2. **Triage.** The report is reproduced and assessed for impact.\n";
const LOOSE_MARKDOWN =
  "1. **No single point of failure**: VaultKeepR stores encrypted vaults on IPFS, a peer-to-peer network that stays reachable while pinned.\n\n" +
  "2. **Zero-knowledge sync**: the server only ever sees encrypted data and a CID pointer.\n";
const NESTED_MARKDOWN =
  "1. First step with **bold** and [a link](/security).\n" +
  "   1. Nested ordered one\n" +
  "   2. Nested ordered two\n" +
  "2. Second outer step.\n";

let browser: Browser;
let css: string;
let pageHtml: string;

beforeAll(async () => {
  const securityHtml = renderToStaticMarkup(await SecurityPage());
  const blogHtml =
    `<div class="vk-post-body" id="blog-tight">${renderBlogMarkdown(TIGHT_MARKDOWN)}</div>` +
    `<div class="vk-post-body" id="blog-loose">${renderBlogMarkdown(LOOSE_MARKDOWN)}</div>` +
    `<div class="vk-post-body" id="blog-nested">${renderBlogMarkdown(NESTED_MARKDOWN)}</div>`;
  pageHtml = `${securityHtml}${blogHtml}`;

  const theme = readFileSync(require.resolve("@vaultkeepr/ui/theme.css"), "utf8");
  const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8")
    .replace('@import "@vaultkeepr/ui/theme.css";', theme);
  const config = require("../../tailwind.config.js");
  const result = await postcss([
    tailwindcss({ ...config, content: [{ raw: pageHtml, extension: "html" }] }),
    autoprefixer()
  ]).process(globals, { from: undefined });
  css = result.css;
  browser = await chromium.launch({ headless: true });
}, 120000);

afterAll(async () => {
  await browser?.close();
});

type LineRect = { left: number; right: number; top: number; bottom: number };

function measureLinesInEvaluate(selector: string): {
  lineRects: LineRect[];
  liDisplay: string;
  liPosition: string;
  liPaddingLeft: number;
  liRight: number;
  liLeft: number;
  badgePosition: string;
  badgeLeft: string;
  badgeTop: string;
  badgeWidth: string;
  badgeHeight: string;
  badgeContent: string;
} {
  const li = document.querySelector(selector) as HTMLElement;
  const style = getComputedStyle(li);
  const badge = getComputedStyle(li, "::before");
  const range = document.createRange();
  range.selectNodeContents(li);
  const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
  const lines: LineRect[] = [];
  for (const rect of rects.sort((a, b) => a.top - b.top)) {
    const line = lines.find((l) => rect.top < l.bottom - 2 && rect.bottom > l.top + 2);
    if (line) {
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.top = Math.min(line.top, rect.top);
      line.bottom = Math.max(line.bottom, rect.bottom);
    } else {
      lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
    }
  }
  const liRect = li.getBoundingClientRect();
  return {
    lineRects: lines,
    liDisplay: style.display,
    liPosition: style.position,
    liPaddingLeft: parseFloat(style.paddingLeft),
    liRight: liRect.right,
    liLeft: liRect.left,
    badgePosition: badge.position,
    badgeLeft: badge.left,
    badgeTop: badge.top,
    badgeWidth: badge.width,
    badgeHeight: badge.height,
    badgeContent: badge.content
  };
}

async function measureLines(page: Awaited<ReturnType<Browser["newPage"]>>, selector: string) {
  return page.evaluate(measureLinesInEvaluate, selector);
}

function expectInlineFlow(
  metrics: Awaited<ReturnType<typeof measureLines>>,
  width: number,
  label: string
) {
  expect(metrics.liDisplay, `${label}: li must not be a grid container`).not.toBe("grid");
  expect(metrics.liDisplay, `${label}: li keeps normal list-item flow`).toBe("list-item");
  expect(metrics.liPosition, `${label}: li anchors the badge`).toBe("relative");
  expect(metrics.liPaddingLeft, `${label}: content starts after the badge gutter`).toBe(48);
  expect(metrics.badgePosition, `${label}: badge is out of flow`).toBe("absolute");
  expect(metrics.badgeLeft, `${label}: badge sits in the left gutter`).toBe("0px");
  expect(metrics.badgeTop, `${label}: badge aligns with the first line`).toBe("2px");
  expect(metrics.badgeWidth, `${label}: badge width`).toBe("30px");
  expect(metrics.badgeHeight, `${label}: badge height`).toBe("30px");
  expect(metrics.badgeContent, `${label}: badge carries the counter`).not.toBe("none");

  const contentLeft = metrics.liLeft + 48;
  expect(metrics.lineRects.length, `${label}: normal line count`).toBeGreaterThan(0);
  expect(metrics.lineRects.length, `${label}: no one-word-per-line stack`).toBeLessThanOrEqual(4);
  for (const line of metrics.lineRects) {
    expect(line.left, `${label}: line starts inside content box`).toBeGreaterThanOrEqual(contentLeft - 1);
    expect(line.right, `${label}: line stays inside the list item`).toBeLessThanOrEqual(metrics.liRight + 1);
    expect(line.right, `${label}: line stays inside the viewport`).toBeLessThanOrEqual(width + 0.5);
  }
  const contentWidth = metrics.liRight - contentLeft;
  const fullLines = metrics.lineRects.slice(0, -1);
  for (const line of fullLines) {
    expect(
      line.right - line.left,
      `${label}: wrapped lines fill the content column instead of a 34px grid cell`
    ).toBeGreaterThan(contentWidth * 0.45);
  }
}

async function openFixture(width: number) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    isMobile: width <= 390,
    hasTouch: width <= 390,
    reducedMotion: "reduce"
  });
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await context.route("**/*", (route) => route.abort());
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${pageHtml}</body></html>`
  );
  await page.evaluate(() => document.documentElement.style.setProperty("--font-dm-sans", "system-ui"));
  return { context, page, consoleErrors, pageErrors };
}

describe("ordered lists in prose flow inline", () => {
  it.each([1280, 390])("keeps /security and blog lists readable at %i px", async (width) => {
    const { context, page, consoleErrors, pageErrors } = await openFixture(width);
    try {
      const overflow = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth
      }));
      expect(overflow.innerWidth).toBe(width);
      expect(overflow.documentWidth, "no horizontal page overflow").toBeLessThanOrEqual(width);
      expect(overflow.bodyWidth, "no horizontal body overflow").toBeLessThanOrEqual(width);

      // /security: the coordinated disclosure list is a tight list with <strong>.
      const security = await measureLines(page, ".vk-prose ol li");
      expectInlineFlow(security, width, `security@${width}`);
      const securityText = await page.locator(".vk-prose ol li").first().textContent();
      expect(securityText).toContain("Intake.");

      // Tight blog list with bold, link and inline code.
      const tight = await measureLines(page, "#blog-tight ol li");
      expectInlineFlow(tight, width, `tight-blog@${width}`);
      const tightInline = await page.evaluate(() => {
        const li = document.querySelector("#blog-tight ol li") as HTMLElement;
        const strong = li.querySelector("strong") as HTMLElement;
        const link = li.querySelector("a") as HTMLElement;
        const code = li.querySelector("code") as HTMLElement;
        const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
        let textAfterStrong: Text | null = null;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node as Text;
          if (strong.contains(text) || !text.textContent?.trim()) continue;
          textAfterStrong = text;
          break;
        }
        if (!textAfterStrong) throw new Error("no text after strong");
        const range = document.createRange();
        range.selectNodeContents(textAfterStrong);
        const afterRect = range.getClientRects()[0] ?? range.getBoundingClientRect();
        return {
          strongTop: strong.getBoundingClientRect().top,
          afterTop: afterRect.top,
          linkLeft: link.getBoundingClientRect().left,
          linkRight: link.getBoundingClientRect().right,
          codeLeft: code.getBoundingClientRect().left,
          codeRight: code.getBoundingClientRect().right,
          liLeft: li.getBoundingClientRect().left,
          liRight: li.getBoundingClientRect().right
        };
      });
      expect(
        Math.abs(tightInline.strongTop - tightInline.afterTop),
        `tight-blog@${width}: text after <strong> stays on the same line`
      ).toBeLessThanOrEqual(3);
      expect(tightInline.linkLeft).toBeGreaterThanOrEqual(tightInline.liLeft + 47);
      expect(tightInline.linkRight).toBeLessThanOrEqual(tightInline.liRight + 1);
      expect(tightInline.codeLeft).toBeGreaterThanOrEqual(tightInline.liLeft + 47);
      expect(tightInline.codeRight).toBeLessThanOrEqual(tightInline.liRight + 1);

      // Loose blog list: marked wraps item content in <p>.
      const looseHasParagraphs = await page.evaluate(() =>
        Array.from(document.querySelectorAll("#blog-loose li")).every((li) => li.querySelector(":scope > p") !== null)
      );
      expect(looseHasParagraphs, "loose list items keep their paragraph wrapper").toBe(true);
      const loose = await measureLines(page, "#blog-loose ol li");
      expectInlineFlow(loose, width, `loose-blog@${width}`);
      const looseParagraph = await page.evaluate(() => {
        const li = document.querySelector("#blog-loose ol li") as HTMLElement;
        const p = li.querySelector(":scope > p") as HTMLElement;
        const liRect = li.getBoundingClientRect();
        const pRect = p.getBoundingClientRect();
        const style = getComputedStyle(p);
        return {
          marginTop: style.marginTop,
          marginBottom: style.marginBottom,
          pLeft: pRect.left,
          liLeft: liRect.left,
          pRight: pRect.right,
          liRight: liRect.right,
          pHeight: pRect.height,
          liHeight: liRect.height
        };
      });
      expect(looseParagraph.marginTop).toBe("0px");
      expect(looseParagraph.marginBottom).toBe("0px");
      expect(looseParagraph.pLeft).toBeGreaterThanOrEqual(looseParagraph.liLeft + 47.5);
      expect(looseParagraph.pLeft).toBeLessThanOrEqual(looseParagraph.liLeft + 49);
      expect(looseParagraph.pRight).toBeLessThanOrEqual(looseParagraph.liRight + 1);
      // The 32px min-height keeps the original grid row rhythm for one-line
      // items so the 30px badge (top 2px) never protrudes into the next item.
      expect(looseParagraph.liHeight).toBeGreaterThanOrEqual(looseParagraph.pHeight - 0.5);
      expect(looseParagraph.liHeight).toBeLessThanOrEqual(Math.max(looseParagraph.pHeight, 32) + 1);

      // Nested ordered list inside an ordered item.
      const nested = await page.evaluate(() => {
        const outer = document.querySelector("#blog-nested ol > li") as HTMLElement;
        const innerOl = outer.querySelector(":scope > ol") as HTMLElement;
        const innerItems = Array.from(innerOl.querySelectorAll(":scope > li")) as HTMLElement[];
        const outerRect = outer.getBoundingClientRect();
        const innerRect = innerOl.getBoundingClientRect();
        const outerRange = document.createRange();
        outerRange.setStartBefore(outer.firstChild as Node);
        outerRange.setEndBefore(innerOl);
        const outerTextRects = Array.from(outerRange.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
        const outerTextBottom = Math.max(...outerTextRects.map((r) => r.bottom));
        return {
          outerContentLeft: outerRect.left + 48,
          outerRight: outerRect.right,
          innerLeft: innerRect.left,
          innerRight: innerRect.right,
          innerTop: innerRect.top,
          outerTextBottom,
          innerItems: innerItems.map((li) => {
            const style = getComputedStyle(li);
            const badge = getComputedStyle(li, "::before");
            const rect = li.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(li);
            const textRects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
            return {
              display: style.display,
              position: style.position,
              paddingLeft: parseFloat(style.paddingLeft),
              badgePosition: badge.position,
              badgeLeft: badge.left,
              badgeTop: badge.top,
              badgeContent: badge.content,
              left: rect.left,
              right: rect.right,
              textLeft: Math.min(...textRects.map((r) => r.left)),
              textRight: Math.max(...textRects.map((r) => r.right))
            };
          })
        };
      });
      expect(nested.innerLeft).toBeGreaterThanOrEqual(nested.outerContentLeft - 1);
      expect(nested.innerRight).toBeLessThanOrEqual(nested.outerRight + 1);
      expect(nested.innerTop).toBeGreaterThanOrEqual(nested.outerTextBottom - 1);
      expect(nested.innerItems).toHaveLength(2);
      for (const [index, item] of nested.innerItems.entries()) {
        expect(item.display, `nested item ${index + 1} keeps list-item flow`).toBe("list-item");
        expect(item.position).toBe("relative");
        expect(item.paddingLeft).toBe(48);
        expect(item.badgePosition).toBe("absolute");
        expect(item.badgeContent, `nested item ${index + 1} keeps its counter badge`).not.toBe("none");
        expect(item.badgeLeft).toBe("0px");
        expect(item.badgeTop).toBe("2px");
        expect(item.left).toBeGreaterThanOrEqual(nested.outerContentLeft - 1);
        expect(item.right).toBeLessThanOrEqual(nested.outerRight + 1);
        expect(item.textLeft).toBeGreaterThanOrEqual(item.left + 47.5);
        expect(item.textRight).toBeLessThanOrEqual(item.right + 1);
        expect(item.textRight).toBeLessThanOrEqual(width + 0.5);
      }

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
