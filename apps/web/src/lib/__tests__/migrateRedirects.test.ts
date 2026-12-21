import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The six migration pages live on the site; every other /migrate/<slug> keeps
 * the historical 308 to docs.vaultkeepr.xyz. next.config.js expresses that as a
 * negative lookahead on the catch-all route, so the lookahead must be anchored
 * to the end of the slug: without the `$`, a future docs slug such as
 * "keeper-entreprise" would match the exclusion, stop being redirected, and
 * land on a site page that does not exist (404).
 *
 * This test reads the real config and checks the implied routing decision, so
 * dropping the anchor fails here instead of silently 404-ing a future page.
 */

const CONFIG_PATH = join(import.meta.dirname, "..", "..", "..", "next.config.js");
const SITE_PAGES = ["1password", "bitwarden", "vaultwarden", "lastpass", "keeper", "apple-keychain"];

function lookaheadAlternatives(config: string, locale: "en" | "fr"): string[] {
  const prefix = locale === "fr" ? "/fr/migrate/:slug(" : "/migrate/:slug(";
  const start = config.indexOf(`source: "${prefix}`);
  if (start === -1) throw new Error(`redirect source not found for ${locale}`);
  const sourceStart = config.indexOf('"', config.indexOf("source:", start)) + 1;
  const sourceEnd = config.indexOf('"', sourceStart);
  const source = config.slice(sourceStart, sourceEnd);
  // source looks like /migrate/:slug((?!a$|b$).*)
  const match = /\(\?!([^)]+)\)/.exec(source);
  if (!match) throw new Error(`no negative lookahead in ${source}`);
  return match[1].split("|").map((part) => part.replace(/\$$/, ""));
}

/** True when the slug is served by a site page instead of the docs redirect. */
function servedBySite(slug: string, alternatives: string[]): boolean {
  return alternatives.includes(slug);
}

describe("migration redirect lookahead", () => {
  const config = readFileSync(CONFIG_PATH, "utf-8");

  it("anchors every alternative to the end of the slug, in both locales", () => {
    for (const locale of ["en", "fr"] as const) {
      const prefix = locale === "fr" ? "/fr/migrate/:slug(" : "/migrate/:slug(";
      const start = config.indexOf(`source: "${prefix}`);
      const sourceEnd = config.indexOf('"', config.indexOf('"', config.indexOf("source:", start)) + 1);
      const source = config.slice(config.indexOf('"', config.indexOf("source:", start)) + 1, sourceEnd);
      const lookahead = /\(\?!([^)]+)\)/.exec(source)?.[1] ?? "";
      for (const name of SITE_PAGES) {
        expect(lookahead, `${locale} must anchor ${name}`).toContain(`${name}$`);
      }
    }
  });

  it("serves the six site pages and still redirects the other slugs", () => {
    for (const locale of ["en", "fr"] as const) {
      const alternatives = lookaheadAlternatives(config, locale);
      expect(alternatives.sort()).toEqual([...SITE_PAGES].sort());
      for (const slug of SITE_PAGES) {
        expect(servedBySite(slug, alternatives), `${slug} should be a site page`).toBe(true);
      }
      for (const slug of ["dashlane", "protonpass", "keepass", "enpass"]) {
        expect(servedBySite(slug, alternatives), `${slug} should redirect to the docs`).toBe(false);
      }
    }
  });

  it("does not swallow a future slug that starts with one of the six names", () => {
    for (const locale of ["en", "fr"] as const) {
      const alternatives = lookaheadAlternatives(config, locale);
      // A future docs page: the exact-match anchor keeps it on the redirect path.
      for (const slug of ["keeper-entreprise", "bitwarden-x", "1password-pro"]) {
        expect(servedBySite(slug, alternatives), `${slug} must not be treated as a site page`).toBe(false);
      }
    }
  });
});
