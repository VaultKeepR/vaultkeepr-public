import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToPipeableStream, renderToString } from "react-dom/server";
import { PassThrough } from "node:stream";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";

const request = vi.hoisted(() => ({
  values: {} as Record<string, string>,
  pathname: "/",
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
vi.mock("next/navigation", () => ({
  usePathname: () => request.pathname
}));
// The app's Vitest prefix alias otherwise points this subpath at index.ts/fr.
// Keep the actual package dictionary; only adapt module resolution for tests.
vi.mock("@vaultkeepr/i18n/fr", async () => {
  const { fr } = await import("@vaultkeepr/i18n");
  return { fr };
});

type Element = React.ReactElement<Record<string, unknown>>;
function findElement(node: React.ReactNode, name: string): Element | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<Record<string, unknown>>(child)) continue;
    if (typeof child.type === "function" && child.type.name === name) return child;
    const found = findElement(child.props.children as React.ReactNode, name);
    if (found) return found;
  }
}

async function requestBootstrap(locale: "en" | "fr") {
  request.values = { "x-locale": locale, "x-nonce": "test-csp-nonce" };
  request.reads.mockClear();
  const { default: RootLayout } = await import("@/app/layout");
  // The root reads x-locale to emit the correct <html lang> for crawlers;
  // /blog/<slug> articles override it from their frontmatter via x-blog-slug
  // (contract in blog-document-lang.test.ts).
  // Metadata stays a static export and htmlLimitedBots blocks streaming, so
  // <head> is still emitted first; the real check lives in the built HTML.
  const root = await (RootLayout({ children: null }) as unknown as Promise<React.ReactElement>);
  expect(request.reads).toHaveBeenCalledOnce();
  const scoped = findElement(root, "RequestScopedShell")!;
  const shell = await (scoped.type as (props: unknown) => Promise<React.ReactNode>)(scoped.props);
  expect(request.reads).toHaveBeenCalledTimes(2);
  const provider = findElement(shell, "Providers")!;
  // React Flight serializes the server props before handing them to the
  // independently compiled client module graph.
  const props = JSON.parse(JSON.stringify({
    initialLocale: provider.props.initialLocale,
    initialMessages: provider.props.initialMessages
  }));
  return { root, shell, provider, props };
}

const pages = [
  { url: "/", locale: "en", kind: "hero", load: () => import("@/app/page") },
  { url: "/fr", locale: "fr", kind: "hero", load: () => import("@/app/fr/page") },
  { url: "/premium", locale: "en", kind: "premium", load: () => import("@/app/premium/page") },
  { url: "/fr/premium", locale: "fr", kind: "premium", load: () => import("@/app/fr/premium/page") },
  { url: "/download", locale: "en", kind: "download", load: () => import("@/app/download/page") },
  { url: "/fr/download", locale: "fr", kind: "download", load: () => import("@/app/fr/download/page") }
] as const;

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

function streamed(node: React.ReactNode) {
  let shellReady!: () => void;
  const shell = new Promise<void>((resolve) => { shellReady = resolve; });
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  const html = new Promise<string>((resolve, reject) => {
    output.on("data", (chunk: Buffer) => chunks.push(chunk));
    output.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    output.on("error", reject);
  });
  const errors: unknown[] = [];
  const controller = renderToPipeableStream(node, {
    onShellReady: shellReady,
    onAllReady: () => controller.pipe(output),
    onError: (error) => { errors.push(error); }
  });
  return { shell, html, errors, abort: () => controller.abort() };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_COMING_SOON", "false");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://vaultkeepr.xyz");
});

afterEach(() => vi.unstubAllEnvs());

describe("public i18n across the RSC/client SSR boundary", () => {
  it.each(pages)("renders the real $url page in $locale without JavaScript", async (page) => {
    request.pathname = page.url;
    const { props } = await requestBootstrap(page.locale);
    const serverI18n = await import("@vaultkeepr/i18n");
    const messages = page.locale === "fr" ? serverI18n.fr : serverI18n.en;
    vi.resetModules();
    const clientI18n = await import("@vaultkeepr/i18n");
    // Opposite-language registry entries must have no effect on a request.
    clientI18n.registerMessages("en", clientI18n.fr);
    clientI18n.registerMessages("fr", clientI18n.en);
    const { Providers } = await import("@/components/Providers");
    const pageModule = await page.load();
    const content = await pageModule.default();
    const html = renderToString(React.createElement(Providers, { ...props, children: content }));
    const dom = new JSDOM(html);
    const expectedTitle = page.kind === "hero"
      ? `${messages.landing.heroH1Prefix} ${messages.landing.heroH1Main}`
      : page.kind === "premium" ? messages.premiumPage.title : messages.downloadPage.title;
    const expectedBody = page.kind === "hero" ? messages.landing.heroSubtitle
      : page.kind === "premium" ? messages.premiumPage.subtitle : messages.downloadPage.extensionDesc;
    try {
      expect(dom.window.document.querySelector("h1")?.textContent).toBe(expectedTitle);
      expect(dom.window.document.querySelector("main")?.textContent).toContain(expectedBody);
      // The English bundle is no longer imported by the client, so the
      // request-scoped shell always ships its own namespaces.
      if (page.locale === "en") expect(Object.keys(props.initialMessages as object)).toEqual(["en"]);
      const evidenceDir = process.env.VK_SSR_EVIDENCE_DIR;
      if (evidenceDir) {
        const name = page.url === "/" ? "en" : page.url.slice(1).replaceAll("/", "-");
        writeFileSync(path.join(evidenceDir, `react-ssr-${name}.html`), html);
      }
    } finally {
      dom.window.close();
    }
  });

  it("ships only immutable marketing namespaces, without the duplicated DOM dictionary", async () => {
    const { provider, shell } = await requestBootstrap("fr");
    const { PUBLIC_MESSAGE_NAMESPACES } = await import("@/lib/publicI18n");
    const { fr, en, getTranslations } = await import("@vaultkeepr/i18n");
    const bootstrap = provider.props.initialMessages as { en: Record<string, unknown>; fr: Record<string, unknown> };
    // French pages also carry EN so the header switch does not need the
    // 103 KB dictionary in the client bundle.
    expect(Object.keys(bootstrap).sort()).toEqual(["en", "fr"]);
    expect(Object.keys(bootstrap.en)).toEqual([...PUBLIC_MESSAGE_NAMESPACES]);
    expect(Object.keys(bootstrap.fr)).toEqual([...PUBLIC_MESSAGE_NAMESPACES]);
    expect(Object.isFrozen(bootstrap)).toBe(true);
    expect(Object.isFrozen(bootstrap.fr)).toBe(true);
    for (const namespace of PUBLIC_MESSAGE_NAMESPACES) {
      expect(Object.isFrozen(bootstrap.fr[namespace])).toBe(true);
      expect(bootstrap.fr[namespace]).toEqual(fr[namespace]);
      expect(bootstrap.fr[namespace]).not.toBe(fr[namespace]);
    }
    expect(getTranslations("fr")).toBe(en);
    const dom = new JSDOM(renderToString(shell));
    try {
      expect(dom.window.document.getElementById("vk-i18n-fr")).toBeNull();
      // <html lang> is server-rendered from x-locale, so no client-side patch
      // may ship: a DOM-only fix is invisible to crawlers.
      const languageScript = [...dom.window.document.querySelectorAll("script")]
        .find((script) => script.textContent?.includes("document.documentElement.lang"));
      expect(languageScript).toBeUndefined();
    } finally {
      dom.window.close();
    }
    const evidenceDir = process.env.VK_SSR_EVIDENCE_DIR;
    if (evidenceDir) {
      writeFileSync(path.join(evidenceDir, "public-bootstrap.json"), JSON.stringify(bootstrap));
      writeFileSync(path.join(evidenceDir, "payload-sizes.json"), JSON.stringify({
        fullFrenchJsonBytes: Buffer.byteLength(JSON.stringify(fr)),
        publicFrenchJsonBytes: Buffer.byteLength(JSON.stringify(bootstrap.fr)),
        namespaces: Object.keys(bootstrap.fr)
      }, null, 2));
    }
  });

  it.each(["fr", "en"] as const)("keeps a suspended %s render isolated while the other locale finishes", async (heldLocale) => {
    const frRequest = await requestBootstrap("fr");
    const enRequest = await requestBootstrap("en");
    vi.resetModules();
    const { LocaleProvider, useLocale } = await import("@/context/LocaleContext");
    const i18n = await import("@vaultkeepr/i18n");
    const gates = { fr: gate(), en: gate() };
    function SuspendedCopy({ locale }: { locale: "en" | "fr" }) {
      React.use(gates[locale].promise);
      const context = useLocale();
      return React.createElement("main", { "data-locale": context.locale },
        React.createElement("h1", null, context.t("downloadPage.title")),
        React.createElement("p", null, context.t("landing.compareSeeAll", { count: 18 })));
    }
    const render = (locale: "en" | "fr") => streamed(React.createElement(LocaleProvider, {
      ...(locale === "fr" ? frRequest.props : enRequest.props),
      children: React.createElement(React.Suspense, { fallback: "waiting" }, React.createElement(SuspendedCopy, { locale }))
    }));
    const held = render(heldLocale);
    await held.shell;
    const otherLocale = heldLocale === "fr" ? "en" : "fr";
    const other = render(otherLocale);
    try {
      await other.shell;
      i18n.registerMessages("en", i18n.fr);
      i18n.registerMessages("fr", i18n.en);
      gates[otherLocale].resolve();
      const otherHtml = await other.html;
      gates[heldLocale].resolve();
      const heldHtml = await held.html;
      for (const [locale, html] of [[otherLocale, otherHtml], [heldLocale, heldHtml]] as const) {
        const dom = new JSDOM(html);
        try {
          const source = locale === "fr" ? i18n.fr : i18n.en;
          expect(dom.window.document.querySelector("main")?.getAttribute("data-locale")).toBe(locale);
          expect(dom.window.document.querySelector("h1")?.textContent).toBe(source.downloadPage.title);
          expect(dom.window.document.querySelector("p")?.textContent)
            .toBe(source.landing.compareSeeAll.replace("{{count}}", "18"));
        } finally {
          dom.window.close();
        }
      }
      expect(held.errors).toEqual([]);
      expect(other.errors).toEqual([]);
    } finally {
      held.abort();
      other.abort();
    }
  });

  it("keeps metadata static and blocking for every UA while the root resolves the locale", async () => {
    request.reads.mockClear();
    const rootModule = await import("@/app/layout");
    const homeModule = await import("@/app/fr/page");
    const metadata = homeModule.generateMetadata();
    expect(metadata).not.toBeInstanceOf(Promise);
    expect(metadata.alternates?.canonical).toBe("https://vaultkeepr.xyz/fr");
    expect(rootModule.metadata.openGraph).toMatchObject({ images: [{ url: "/opengraph-image" }] });
    expect(metadata.openGraph).toMatchObject({ images: [{ url: "/opengraph-image" }] });
    // The root is async only to read x-locale; metadata above must stay a
    // static export, which is what keeps <head> first.
    await rootModule.default({ children: null });
    expect(request.reads).toHaveBeenCalledOnce();
    const require = createRequire(import.meta.url);
    const config = require(path.join(process.cwd(), "next.config.js"));
    for (const ua of ["Googlebot", "GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Mozilla/5.0"]) {
      expect(config.htmlLimitedBots.test(ua)).toBe(true);
    }
  });

  it("limits the root JSON-LD to site identity without global commercial offers", async () => {
    const { shell } = await requestBootstrap("fr");
    const dom = new JSDOM(renderToString(shell));
    try {
      const graph = JSON.parse(dom.window.document.querySelector('script[type="application/ld+json"]')!.textContent!);
      expect(graph["@graph"].map((entity: Record<string, unknown>) => entity["@type"]))
        .toEqual(["Organization", "WebSite"]);
      expect(graph["@graph"].every((entity: Record<string, unknown>) => !("offers" in entity))).toBe(true);
      expect(graph["@graph"][1].publisher["@id"]).toBe(graph["@graph"][0]["@id"]);
    } finally {
      dom.window.close();
    }
  });

  it("bootstraps French SSR from the real request-scoped shell", async () => {
    const { props } = await requestBootstrap("fr");
    const { fr } = await import("@vaultkeepr/i18n");
    vi.resetModules();
    const clientI18n = await import("@vaultkeepr/i18n");
    expect(clientI18n.getTranslations("fr")).toBe(clientI18n.en);
    const { Providers } = await import("@/components/Providers");
    const { HeroSection } = await import("@/components/landing/HeroSection");
    const html = renderToString(React.createElement(Providers, {
      ...props,
      children: React.createElement(HeroSection)
    }));
    const dom = new JSDOM(html);
    try {
      expect(dom.window.document.querySelector("h1")?.textContent)
        .toBe(`${fr.landing.heroH1Prefix} ${fr.landing.heroH1Main}`);
      expect(dom.window.document.querySelector("#hero")?.textContent).toContain(fr.landing.heroSubtitle);
    } finally {
      dom.window.close();
    }
  });

  it("renders the French hero before hydration without a shared message registry", async () => {
    // RSC and client SSR have separate module registries in Next. Serialize the
    // real dictionary, then load a fresh registry for the client render.
    const serverI18n = await import("@vaultkeepr/i18n");
    serverI18n.registerMessages("fr", serverI18n.fr);
    const bootstrap = JSON.parse(JSON.stringify({
      fr: {
        landing: serverI18n.fr.landing,
        socialProof: serverI18n.fr.socialProof,
        premiumPage: serverI18n.fr.premiumPage,
        downloadPage: serverI18n.fr.downloadPage
      }
    }));
    vi.resetModules();
    const clientI18n = await import("@vaultkeepr/i18n");
    expect(clientI18n).not.toBe(serverI18n);
    expect(clientI18n.getTranslations("fr")).toBe(clientI18n.en);
    const { Providers } = await import("@/components/Providers");
    const { HeroSection } = await import("@/components/landing/HeroSection");

    const html = renderToString(React.createElement(Providers, {
      initialLocale: "fr",
      ...{ initialMessages: bootstrap },
      children: React.createElement(HeroSection)
    }));
    const dom = new JSDOM(html);
    try {
      const expectedTitle = `${serverI18n.fr.landing.heroH1Prefix} ${serverI18n.fr.landing.heroH1Main}`;
      expect(dom.window.document.querySelector("h1")?.textContent).toBe(expectedTitle);
      expect(dom.window.document.querySelector("#hero")?.textContent).toContain(serverI18n.fr.landing.heroSubtitle);
      expect(dom.window.document.querySelector("#hero")?.textContent).not.toContain(serverI18n.en.landing.heroSubtitle);
    } finally {
      dom.window.close();
    }
  });
});
