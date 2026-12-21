import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium, type Browser } from "@playwright/test";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import ComparePage from "@/app/compare/[competitor]/page";
import ComparePageFr from "@/app/fr/compare/[competitor]/page";

// This is a real Chromium geometry/interaction test of route SSR and the
// application's CSS. It is not a deployed Next.js page or a physical phone.
// Shared navigation is outside this comparison-table regression's scope.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/landing/LandingHeader", () => ({ LandingHeader: () => null }));
vi.mock("@/components/landing/LandingFooter", () => ({ LandingFooter: () => null }));

const require = createRequire(import.meta.url);
const evidenceDir = process.env.COMPARE_EVIDENCE_DIR;
const fixtures = new Map<string, string>();
const measurements: Array<Record<string, unknown>> = [];
let browser: Browser;
let css: string;

beforeAll(async () => {
  const rawHtml: string[] = [];
  for (const locale of ["en", "fr"] as const) {
    for (const slug of ["bitwarden", "keepass"]) {
      const route = locale === "fr" ? ComparePageFr : ComparePage;
      const html = renderToStaticMarkup(await route({ params: Promise.resolve({ competitor: slug }) }));
      fixtures.set(`${locale}/${slug}`, html);
      rawHtml.push(html);
    }
  }
  const theme = readFileSync(require.resolve("@vaultkeepr/ui/theme.css"), "utf8");
  const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8")
    .replace('@import "@vaultkeepr/ui/theme.css";', theme);
  const config = require("../../tailwind.config.js");
  const result = await postcss([
    tailwindcss({ ...config, content: rawHtml.map((raw) => ({ raw, extension: "html" })) }),
    autoprefixer()
  ]).process(globals, { from: undefined });
  css = result.css;
  browser = await chromium.launch({ headless: true });
  if (evidenceDir) mkdirSync(evidenceDir, { recursive: true });
}, 120000);

afterAll(async () => {
  if (evidenceDir) {
    writeFileSync(join(evidenceDir, "mobile-results.json"), JSON.stringify({
      scope: "isolated route SSR, shared navigation mocked, real app CSS, system font fallback, Chromium touch emulation",
      browser: browser?.version(),
      expectedCases: cases.length,
      collectedCases: measurements.length,
      measurements
    }, null, 2));
  }
  await browser?.close();
});

const cases = ["en", "fr"].flatMap((locale) =>
  ["bitwarden", "keepass"].flatMap((slug) => [320, 360, 390].map((width) => ({ locale, slug, width })))
);

describe("mobile comparison tables", () => {
  it.each(cases)("allows touch and keyboard access to $slug's final column in $locale at $width px", async ({ locale, slug, width }) => {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce"
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await context.route("**/*", (route) => route.abort());
    const record: Record<string, unknown> = { locale, slug, width, consoleErrors, pageErrors };
    measurements.push(record);
    try {
      await page.setContent(`<!doctype html><html lang="${locale}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${fixtures.get(`${locale}/${slug}`)}</body></html>`);
      // Next's font loader is outside the route-only fixture. Geometry is not
      // mocked; use a stated system-font fallback instead of downloading fonts.
      await page.evaluate(() => document.documentElement.style.setProperty("--font-dm-sans", "system-ui"));
      const table = page.locator("table");
      await table.scrollIntoViewIfNeeded();
      const scrollport = table.locator("..");
      const metrics = () => table.evaluate((element) => {
        const container = element.parentElement!;
        const bounds = container.getBoundingClientRect();
        const contentLeft = bounds.left + container.clientLeft;
        const contentRight = contentLeft + container.clientWidth;
        const finalCells = [...element.querySelectorAll("tr > :last-child")];
        return {
          innerWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          containerWidth: container.clientWidth,
          tableWidth: element.getBoundingClientRect().width,
          scrollWidth: container.scrollWidth,
          scrollLeft: container.scrollLeft,
          overflowX: getComputedStyle(container).overflowX,
          tabindex: container.getAttribute("tabindex"),
          role: container.getAttribute("role"),
          describedBy: container.getAttribute("aria-describedby"),
          finalColumnVisible: finalCells.every((cell) => {
            const rect = cell.getBoundingClientRect();
            return rect.left >= contentLeft - 1 && rect.right <= contentRight + 1;
          }),
          screenReaderValues: [...element.querySelectorAll("span.sr-only")].map((node) => node.textContent)
        };
      });
      const initial = await metrics();
      record.initial = initial;
      if (evidenceDir) await page.screenshot({ path: join(evidenceDir, `${locale}-${slug}-${width}-initial.png`) });
      expect(initial.innerWidth).toBe(width);
      expect(initial.overflowX).toBe("auto");
      expect(initial.tableWidth).toBeGreaterThanOrEqual(640);
      expect(initial.containerWidth).toBeLessThan(width);
      expect(initial.scrollWidth).toBeGreaterThan(initial.containerWidth);
      expect(initial.documentWidth).toBeLessThanOrEqual(width);
      expect(initial.tabindex).toBe("0");
      expect(initial.role).toBe("region");
      expect(initial.screenReaderValues).toContain(locale === "fr" ? "Oui" : "Yes");
      expect(initial.screenReaderValues.length).toBeGreaterThanOrEqual(3);
      expect(initial.describedBy).toBeTruthy();
      const hint = page.locator(`#${initial.describedBy}`);
      expect(await hint.isVisible()).toBe(true);
      expect(await hint.textContent()).toMatch(locale === "fr" ? /défil|flèches/i : /scroll|arrow/i);

      // Reach the last column with native keyboard scrolling, not scrollLeft
      // writes or fabricated DOM geometry.
      await scrollport.focus();
      expect(await scrollport.evaluate((el) => document.activeElement === el)).toBe(true);
      for (let i = 0; i < 40; i++) {
        if (await scrollport.evaluate((el) => el.scrollLeft >= el.scrollWidth - el.clientWidth - 1)) break;
        await page.keyboard.press("ArrowRight");
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      }
      await page.waitForFunction(() => {
        const el = document.querySelector("table")!.parentElement!;
        return el.scrollLeft >= el.scrollWidth - el.clientWidth - 1;
      }, undefined, { timeout: 5000 });
      const keyboard = await metrics();
      record.keyboard = keyboard;
      expect(keyboard.scrollLeft).toBeGreaterThan(0);
      expect(keyboard.finalColumnVisible).toBe(true);
      expect(keyboard.documentWidth).toBeLessThanOrEqual(width);

      // Reset only the test's starting position, then use a native touch scroll
      // gesture to prove that overflow is actionable on a mobile viewport.
      await scrollport.evaluate((el) => { el.scrollLeft = 0; });
      await scrollport.scrollIntoViewIfNeeded();
      // Chromium occasionally leaves a 1px residual scroll after the write
      // (seen once per ~4 runs on two-core CI). Re-apply the reset on every
      // poll frame and accept a <=1px residual: this is the touch phase's
      // starting point, not a product contract.
      await page.waitForFunction(() => {
        const el = document.querySelector("table")!.parentElement!;
        if (el.scrollLeft !== 0) { el.scrollLeft = 0; return false; }
        return true;
      }, undefined, { timeout: 5000 });
      const box = await scrollport.boundingBox();
      expect(box).not.toBeNull();
      expect((await metrics()).scrollLeft).toBeLessThanOrEqual(1);
      await scrollport.evaluate((el) => {
        el.setAttribute("data-probe-touch-moves", "0");
        el.addEventListener("touchmove", () => {
          el.setAttribute("data-probe-touch-moves", String(Number(el.getAttribute("data-probe-touch-moves")) + 1));
        }, { passive: true });
      });
      const session = await context.newCDPSession(page);
      // Keep each swipe inside the viewport. A native control established that
      // synthesizeScrollGesture(touch) emitted no touchmove in this Chromium,
      // whereas dispatchTouchEvent pans an auto scroller but not a hidden one.
      for (let swipe = 0; swipe < 5; swipe++) {
        if (await scrollport.evaluate((el) => el.scrollLeft >= el.scrollWidth - el.clientWidth - 1)) break;
        const xStart = box!.x + box!.width - 20;
        const xEnd = box!.x + 20;
        const y = Math.min(850, Math.max(25, box!.y + 60));
        await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: xStart, y, id: 1 }] });
        for (let step = 1; step <= 12; step++) {
          await session.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: xStart + (xEnd - xStart) * step / 12, y, id: 1 }]
          });
          await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        }
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      const touch = await metrics();
      record.touch = touch;
      record.nativeTouchMoves = Number(await scrollport.getAttribute("data-probe-touch-moves"));
      expect(record.nativeTouchMoves).toBeGreaterThan(0);
      expect(touch.scrollLeft).toBeGreaterThan(0);
      expect(touch.finalColumnVisible).toBe(true);
      expect(touch.documentWidth).toBeLessThanOrEqual(width);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
      record.passed = true;
      if (evidenceDir) await page.screenshot({ path: join(evidenceDir, `${locale}-${slug}-${width}-touch.png`) });
    } catch (error) {
      record.passed = false;
      record.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      await context.close();
    }
  });
});
