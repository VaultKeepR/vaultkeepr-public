// @vitest-environment jsdom
import { afterAll, describe, expect, it, vi } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import CompareIndexPage from "@/app/compare/page";
import CompareIndexPageFr from "@/app/fr/compare/page";
import { COMPETITORS } from "@/data/pSeoData";
import { migrationGuideHref } from "@/lib/migrationLinks";
import ComparePage, { generateMetadata as metadataEn, generateStaticParams as staticParamsEn } from "@/app/compare/[competitor]/page";
import ComparePageFr, { generateMetadata as metadataFr, generateStaticParams as staticParamsFr } from "@/app/fr/compare/[competitor]/page";
import { buildSitemapEntries, serializeSitemapXml } from "@/lib/buildSitemap";
import { faqId } from "@/components/landing/Faq";

// Only request context and shared navigation are replaced; comparison content
// and its JSON-LD are rendered from the real route modules and real data.
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-nonce": "compare-test-nonce" })
}));
vi.mock("@/components/landing/LandingHeader", () => ({
  LandingHeader: () => createElement("header", { "data-testid": "landing-header" })
}));
vi.mock("@/components/landing/LandingFooter", () => ({ LandingFooter: () => null }));

async function renderComparison(slug: string, locale: "en" | "fr" = "en") {
  const page = locale === "fr" ? ComparePageFr : ComparePage;
  const html = renderToStaticMarkup(await page({ params: Promise.resolve({ competitor: slug }) }));
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = html;
  return { doc, html };
}

function faqEntries(doc: Document) {
  const graphs = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map((script) => JSON.parse(script.textContent ?? "{}"))
    .flatMap((schema) => schema["@graph"] ?? [schema]);
  return graphs.find((schema) => schema["@type"] === "FAQPage")?.mainEntity as Array<{
    name: string;
    acceptedAnswer: { text: string };
  }>;
}

/** The one FAQ rendering is components/landing/Faq.tsx: a native <details>
 * with a stable anchor id per question, the question in the summary's first
 * span, and the answer block followed by a direct-link <p>. */
const FAQ_LINK_LABEL = {
  en: "Direct link to this question",
  fr: "Lien direct vers cette question"
} as const;

function faqDomEntry(doc: Document, entry: { name: string; acceptedAnswer: { text: string } }, locale: "en" | "fr") {
  const anchor = faqId(entry.name);
  const details = doc.querySelector(`details#${anchor}`);
  const question = details?.querySelector("summary > span:first-child")?.textContent ?? null;
  const answerBlock = details?.querySelector("summary + div");
  const visible = (answerBlock?.textContent ?? "").replace(/\s+/g, " ").trim();
  const label = FAQ_LINK_LABEL[locale];
  const answer = visible.endsWith(label) ? visible.slice(0, visible.length - label.length).trim() : visible;
  return { details, question, answer };
}

afterAll(async () => {
  const evidenceDir = process.env.COMPARE_EVIDENCE_DIR;
  if (!evidenceDir) return;
  mkdirSync(evidenceDir, { recursive: true });
  const inventory: Array<Record<string, unknown>> = [];
  for (const locale of ["en", "fr"] as const) {
    for (const comp of Object.values(COMPETITORS)) {
      const metadata = await (locale === "fr" ? metadataFr : metadataEn)({ params: Promise.resolve({ competitor: comp.slug }) });
      const { doc } = await renderComparison(comp.slug, locale);
      const faqs = faqEntries(doc);
      const faqParity = faqs.every((faq) => {
        const { question, answer } = faqDomEntry(doc, faq, locale);
        return question === faq.name && answer === faq.acceptedAnswer.text;
      });
      inventory.push({ slug: comp.slug, locale, comparisonKind: comp.comparisonKind, metadata, factsCheckedAt: comp.factsCheckedAt, sources: comp.sources, faqCount: faqs.length, faqParity, mainTargetCount: doc.querySelectorAll("main#main-content").length });
    }
  }
  const sitemap = buildSitemapEntries();
  writeFileSync(join(evidenceDir, "comparison-inventory.json"), JSON.stringify({
    scope: "real route metadata and SSR, request context and shared navigation mocked; not served Next.js HTML",
    expectedRoutes: Object.keys(COMPETITORS).length * 2,
    collectedRoutes: inventory.length,
    inventory,
    sitemap
  }, null, 2));
  writeFileSync(join(evidenceDir, "sitemap.xml"), serializeSitemapXml(sitemap));
}, 120000);

describe("comparison FAQ", () => {
  for (const locale of ["en", "fr"] as const) {
    it(`keeps ${locale} visible answers identical to the JSON-LD with Premium-only Shamir recovery`, async () => {
      const { doc } = await renderComparison("bitwarden", locale);
      const entries = faqEntries(doc);
      expect(entries).toHaveLength(5);
      for (const entry of entries) {
        const { details, question, answer } = faqDomEntry(doc, entry, locale);
        expect(details, `${entry.name}: <details id> missing`).toBeDefined();
        expect(question, `${entry.name}: visible question`).toBe(entry.name);
        expect(answer, `${entry.name}: visible answer identical to JSON-LD`).toBe(entry.acceptedAnswer.text);
      }
      const pricing = entries.find((entry) => /free|gratuit/i.test(entry.name));
      expect(pricing?.acceptedAnswer.text).toContain("Premium");
      expect(pricing?.acceptedAnswer.text).toContain(locale === "fr" ? "Shamir 3-sur-5" : "Shamir 3-of-5");
      expect(pricing?.acceptedAnswer.text).not.toMatch(/never.*paywall|jamais.*paywall|free forever|gratuit pour toujours/i);
      const storage = entries.find((entry) => /stored|stockées/i.test(entry.name));
      expect(storage?.acceptedAnswer.text).toContain("IPFS");
      expect(storage?.acceptedAnswer.text).toContain("S3");
      expect(storage?.acceptedAnswer.text).toContain(locale === "fr" ? "épinglage" : "pinning");
      const answers = entries.map((entry) => entry.acceptedAnswer.text).join(" ");
      expect(answers).not.toMatch(/Absolutely|Absolument|Nobody.*can read|Personne.*ne peut lire|no server ever|aucun serveur.*jamais/i);
      expect(answers).toContain("PRF");
    });

    it(`uses ${locale} source-specific exports instead of a universal CSV migration`, async () => {
      for (const [slug, format] of [["1password", "1PUX"], ["bitwarden", locale === "fr" ? "JSON non chiffré" : "unencrypted JSON"], ["keepass", "XML"], ["lesspass", locale === "fr" ? "manuellement" : "manually"], ["spectre", locale === "fr" ? "manuellement" : "manually"]]) {
        const { doc } = await renderComparison(slug, locale);
        const migration = faqEntries(doc)[0];
        expect(migration.acceptedAnswer.text, slug).toContain(format);
        if (slug === "lesspass" || slug === "spectre") {
          expect(migration.acceptedAnswer.text, slug).not.toContain("CSV");
        }
      }
    });
  }
});

describe("sourced comparison content", () => {
  for (const locale of ["en", "fr"] as const) {
    it.each(Object.keys(COMPETITORS))(`gives %s dated primary sources and a specific ${locale} comparison`, async (slug) => {
      const comp = COMPETITORS[slug];
      const { doc } = await renderComparison(slug, locale);
      const faqs = faqEntries(doc);
      expect(faqs).toHaveLength(5);
      for (const faq of faqs) {
        const { details, question, answer } = faqDomEntry(doc, faq, locale);
        expect(details, `${slug}: ${faq.name}: <details id> missing`).toBeDefined();
        expect(question, `${slug}: ${faq.name}: visible question`).toBe(faq.name);
        expect(answer, `${slug}: ${faq.name}: visible answer identical to JSON-LD`).toBe(faq.acceptedAnswer.text);
      }
      expect(comp.factsCheckedAt ?? "", `${slug}: missing fact-check date`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(comp.sources?.length, slug).toBeGreaterThan(0);
      expect(doc.querySelector("time")?.getAttribute("datetime")).toBe(comp.factsCheckedAt);
      const sourceLinks = [...doc.querySelectorAll("#comparison-sources a")].map((a) => a.getAttribute("href"));
      for (const source of comp.sources) {
        expect(new URL(source.url).protocol).toBe("https:");
        expect(sourceLinks, slug).toContain(source.url);
      }
      for (const part of ["security", "storage", "access"] as const) {
        expect(doc.querySelector(`#competitor-${part}`)?.textContent).toContain(comp.comparison[locale][part]);
      }
      const paragraphs = [...doc.querySelectorAll("section p")].map((p) => p.textContent).join(" ");
      expect(paragraphs).not.toMatch(/millions of guesses|millions de combinaisons|financially and technically unfeasible|économiquement et techniquement irréalisable|no central database|Aucun piratage de base|no server to run|aucun serveur à maintenir/i);
      expect(doc.querySelector("table")?.textContent).not.toMatch(/Verifiable Builds|Builds Vérifiables/);
    });

    it(`qualifies ${locale} KDF choices instead of assigning PBKDF2 to every competitor`, async () => {
      const bitwarden = await renderComparison("bitwarden", locale);
      const keepass = await renderComparison("keepass", locale);
      const nordpass = await renderComparison("nordpass", locale);
      const spectre = await renderComparison("spectre", locale);
      expect(bitwarden.doc.querySelector("#competitor-security")?.textContent ?? "").toContain("Argon2id");
      expect(bitwarden.doc.querySelector("#competitor-security")?.textContent ?? "").toContain("PBKDF2");
      expect(keepass.doc.querySelector("#competitor-security")?.textContent ?? "").toContain("AES-KDF");
      expect(keepass.doc.querySelector("#competitor-storage")?.textContent ?? "").toContain(".kdbx");
      expect(keepass.doc.querySelector("main")?.textContent ?? "").not.toMatch(/AWS|Azure|Amazon Web Services/);
      expect(nordpass.doc.querySelector("tbody tr:first-child")?.textContent ?? "").toContain("Argon2id");
      expect(nordpass.doc.querySelector("tbody tr:first-child")?.textContent ?? "").not.toContain("PBKDF2");
      expect(spectre.doc.querySelector("#competitor-security")?.textContent ?? "").toContain("scrypt");
    });
  }
});

describe("comparison indexing policy", () => {
  const excluded = ["frame", "mullvad-vpn", "trezor-suite"];
  const retained = Object.keys(COMPETITORS).filter((slug) => !excluded.includes(slug));

  for (const locale of ["en", "fr"] as const) {
    it.each(excluded)(`keeps %s accessible and self-canonical but noindex,follow in ${locale}`, async (slug) => {
      const meta = await (locale === "fr" ? metadataFr : metadataEn)({ params: Promise.resolve({ competitor: slug }) });
      expect(meta.robots ?? {}).toMatchObject({ index: false, follow: true, googleBot: { index: false, follow: true } });
      expect(meta.alternates?.canonical).toBe(`${locale === "fr" ? "/fr" : ""}/compare/${slug}`);
      expect(meta.alternates?.languages).toEqual({ "x-default": `/compare/${slug}`, en: `/compare/${slug}`, fr: `/fr/compare/${slug}` });
      expect(String(meta.title)).not.toMatch(/alternative/i);
      const { doc } = await renderComparison(slug, locale);
      expect(doc.querySelector("h1")?.textContent).toContain(COMPETITORS[slug].name);
      expect(doc.querySelector("#comparison-scope")?.textContent ?? "").toContain(locale === "fr" ? "pas un gestionnaire de mots de passe" : "not a password manager");
      expect(faqEntries(doc)[0].name).not.toMatch(/transfer my passwords|transférer mes mots de passe/i);
      expect(doc.querySelector(`a[href="${migrationGuideHref(slug, locale)}"]`)).not.toBeNull();
    });

    it(`retains every genuine password comparison in the ${locale} hub`, async () => {
      const page = locale === "fr" ? CompareIndexPageFr : CompareIndexPage;
      const doc = document.implementation.createHTMLDocument();
      doc.body.innerHTML = renderToStaticMarkup(await page());
      const prefix = `${locale === "fr" ? "/fr" : ""}/compare/`;
      const actual = [...doc.querySelectorAll(`a[href^="${prefix}"]`)].map((a) => a.getAttribute("href")?.slice(prefix.length)).sort();
      expect(actual).toEqual([...retained].sort());
      expect(actual).toContain("lesspass");
      expect(actual).toContain("spectre");
      expect(doc.querySelector("main")?.textContent ?? "").not.toMatch(/removes the single point of failure|élimine le point de vulnérabilité/i);
    });

    it.each(retained)(`keeps %s indexable in ${locale}`, async (slug) => {
      const meta = await (locale === "fr" ? metadataFr : metadataEn)({ params: Promise.resolve({ competitor: slug }) });
      expect(meta.robots ?? {}).toMatchObject({ index: true, follow: true });
    });
  }

  it("keeps all legacy comparison routes in both static-param inventories", async () => {
    const expected = Object.keys(COMPETITORS).map((competitor) => ({ competitor }));
    expect(await staticParamsEn()).toEqual(expected);
    expect(await staticParamsFr()).toEqual(expected);
  });

  it("excludes exactly the six out-of-category URLs from the real sitemap and hreflang entries", () => {
    const entries = buildSitemapEntries();
    const comparePaths = entries.map((entry) => new URL(entry.url).pathname).filter((path) => /^\/(fr\/)?compare\//.test(path)).sort();
    const expected = retained.flatMap((slug) => [`/compare/${slug}`, `/fr/compare/${slug}`]).sort();
    expect(comparePaths).toEqual(expected);
    const xmlDoc = new DOMParser().parseFromString(serializeSitemapXml(entries), "application/xml");
    expect(xmlDoc.querySelector("parsererror")).toBeNull();
    const serializedUrls = [...xmlDoc.getElementsByTagNameNS("http://www.sitemaps.org/schemas/sitemap/0.9", "loc")].map((node) => node.textContent);
    const languageLinks = [...xmlDoc.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "link")];
    const expectedLanguageLinks = entries.reduce((count, entry) => count + Object.keys(entry.alternates?.languages ?? {}).length, 0);
    expect(languageLinks.length).toBeGreaterThan(0);
    expect(languageLinks).toHaveLength(expectedLanguageLinks);
    for (const slug of excluded) {
      expect(serializedUrls.some((url) => url?.endsWith(`/compare/${slug}`))).toBe(false);
      expect(languageLinks.some((node) => node.getAttribute("href")?.endsWith(`/compare/${slug}`))).toBe(false);
    }
    expect(new Set(serializedUrls).size).toBe(serializedUrls.length);
    expect(entries.some((entry) => entry.url.endsWith("/compare"))).toBe(true);
    expect(entries.some((entry) => entry.url.endsWith("/fr/compare"))).toBe(true);
  });
});

describe("comparison landmarks", () => {
  function checkLandmark(doc: Document) {
    expect(doc.querySelectorAll("#main-content")).toHaveLength(1);
    const main = doc.querySelector("main#main-content");
    expect(main?.getAttribute("tabindex")).toBe("-1");
    const header = doc.querySelector('[data-testid="landing-header"]');
    expect(header?.compareDocumentPosition(main!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  }

  for (const locale of ["en", "fr"] as const) {
    it(`provides a focusable ${locale} comparison skip target after shared navigation`, async () => {
      checkLandmark((await renderComparison("bitwarden", locale)).doc);
    });

    it(`provides a focusable ${locale} hub skip target after shared navigation`, async () => {
      const page = locale === "fr" ? CompareIndexPageFr : CompareIndexPage;
      const doc = document.implementation.createHTMLDocument();
      doc.body.innerHTML = renderToStaticMarkup(await page());
      checkLandmark(doc);
    });
  }
});

describe("comparison facts", () => {
  it("renders the observed Bitwarden annual Premium price in USD in both languages", async () => {
    expect(COMPETITORS.bitwarden.price).toBe("Free (Premium: $19.80 / year, billed annually)");
    expect(COMPETITORS.bitwarden.priceFr).toBe("Gratuit (Premium : 19,80 USD / an, facturé annuellement)");
    for (const locale of ["en", "fr"] as const) {
      const { doc } = await renderComparison("bitwarden", locale);
      const cells = [...doc.querySelectorAll("tbody tr:last-child td")];
      expect(cells[2]?.textContent).toBe(locale === "fr" ? COMPETITORS.bitwarden.priceFr : COMPETITORS.bitwarden.price);
      expect(cells[2]?.textContent).not.toContain("€");
    }
  });
});
