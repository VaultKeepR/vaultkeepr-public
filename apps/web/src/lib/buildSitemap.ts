import type { MetadataRoute } from "next";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import lastmodByPath from "../data/sitemap-lastmod.json";
import { getSiteOrigin } from "@/lib/siteUrl";
import { COMPETITORS, DELETE_SERVICES, FORGOT_SERVICES } from "@/data/pSeoData";
import { isPasswordComparison } from "@/lib/compareContent";
import { MIGRATION_PAGES } from "@/lib/migrationPages";

// ---- Real per-page lastmod ----
// Google uses sitemap lastmod to prioritize recrawls. File mtimes are not a
// usable signal: a checkout or deploy stamps every file with the same time,
// which produced a handful of identical lastmod values. The last git commit
// that touched a route's source files is the real change date. When git
// history is not available, lastmod is omitted rather than invented.
const APP_DIR = join(process.cwd(), "src", "app");

function gitLastModified(paths: string[]): Date | undefined {
  const existing = paths.filter((p) => fs.existsSync(p));
  if (existing.length === 0) return undefined;
  try {
    const out = execFileSync(
      "git",
      ["log", "-1", "--format=%cI", "--", ...existing],
      { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
    return out ? new Date(out) : undefined;
  } catch {
    return undefined;
  }
}

// Programmatic compare/* pages render from pSeoData.ts and the dynamic
// [competitor] routes: one shared change date.
const PSEO_LASTMOD = gitLastModified([
  join(process.cwd(), "src", "data", "pSeoData.ts"),
  join(APP_DIR, "compare", "[competitor]", "page.tsx"),
  join(APP_DIR, "fr", "compare", "[competitor]", "page.tsx")]);

// The six migration guides are hand-written pages that render from
// migrationPages.ts, so their change date is the last edit of that copy, not
// the pSeoData date (SEO fix 2026-12-10, item 4: lastmod was missing for all
// twelve migration URLs).
const MIGRATE_LASTMOD = gitLastModified([
  join(process.cwd(), "src", "lib", "migrationPages.ts"),
  join(APP_DIR, "migrate", "[slug]", "page.tsx"),
  join(APP_DIR, "fr", "migrate", "[slug]", "page.tsx"),
  join(process.cwd(), "src", "components", "migrate", "MigrationView.tsx")]);

// Generated at dev time by `src/lib/sitemapLastmod.generate.test.ts` (git
// history). The production build runs without git, so it reads this file.
// SITEMAP_LASTMOD_GENERATE=1 skips the lookup so generation uses git again.
function lookupLastmod(url: string): Date | undefined {
  if (process.env.SITEMAP_LASTMOD_GENERATE === "1") return undefined;
  const value = (lastmodByPath as Record<string, string>)[new URL(url).pathname];
  return value ? new Date(value) : undefined;
}

function routeLastMod(routePath: string): Date | undefined {
  if (/^(fr\/)?migrate\//.test(routePath)) return MIGRATE_LASTMOD ?? PSEO_LASTMOD;
  if (/^(fr\/)?compare\//.test(routePath)) return PSEO_LASTMOD;
  return gitLastModified([
    join(APP_DIR, routePath || ".", "page.tsx"),
    join(APP_DIR, routePath || ".", "page.ts"),
    join(APP_DIR, routePath || ".", "page.mdx")
  ]);
}

type HrefLang = Record<string, string>;

function urlAt(base: string, path: string): string {
  return `${base}/${path}`.replace(/\/$/, "") || base;
}

function languageAlternates(
base: string,
enPath: string,
frPath: string)
: HrefLang {
  return {
    "x-default": urlAt(base, enPath),
    en: urlAt(base, enPath),
    fr: urlAt(base, frPath)
  };
}

function entry(
base: string,
path: string,
opts?: {
  lastmod?: Date;
  changefreq?: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority?: number;
  languages?: HrefLang;
})
: MetadataRoute.Sitemap[number] {
  return {
    url: urlAt(base, path),
    lastModified: opts?.lastmod ?? lookupLastmod(urlAt(base, path)) ?? routeLastMod(path),
    changeFrequency: opts?.changefreq ?? "monthly",
    priority: opts?.priority ?? 0.6,
    ...(opts?.languages ?
    { alternates: { languages: opts.languages } } :
    {})
  };
}



const LANG_PAIRS: Record<string, string> = {
  "": "fr",
  download: "fr/download",
  "password-manager": "fr/gestionnaire-mots-de-passe",
  pricing: "fr/pricing",
  compare: "fr/compare",
  migrate: "fr/migrate",
  "delete-account": "fr/supprimer-compte",
  "forgot-password": "fr/mot-de-passe-oublie",
  "self-hosted": "fr/auto-heberge",
  "password-strength-checker": "fr/testeur-robustesse-mot-de-passe",
  security: "fr/security",
  privacy: "fr/privacy",
  terms: "fr/terms",
  support: "fr/support",
  about: "fr/about",
  };

export function buildSitemapEntries(): MetadataRoute.Sitemap {
  const base = getSiteOrigin().replace(/\/$/, "");
  const competitorSlugs = Object.values(COMPETITORS).filter(isPasswordComparison).map((comp) => comp.slug);
  const deleteSlugs = Object.keys(DELETE_SERVICES);
  const forgotSlugs = Object.keys(FORGOT_SERVICES);

  const routes: MetadataRoute.Sitemap = [];

  const enStatic: Array<
    [string, MetadataRoute.Sitemap[number]["changeFrequency"], number]> =
  [
    ["", "weekly", 1.0],
    ["download", "weekly", 0.9],
    ["password-manager", "monthly", 0.9],
    ["pricing", "monthly", 0.9],
    ["compare", "weekly", 0.8],
    ["migrate", "monthly", 0.7],
    ["delete-account", "weekly", 0.8],
    ["forgot-password", "weekly", 0.7],
    ["password-strength-checker", "weekly", 0.8],
    ["self-hosted", "monthly", 0.8],
    ["zero-knowledge", "monthly", 0.8],
    ["support", "monthly", 0.5],
    ["security", "monthly", 0.6],
    ["privacy", "yearly", 0.4],
    ["terms", "yearly", 0.4],
    ["about", "monthly", 0.5],
];

  for (const [p, cf, pr] of enStatic) {
    const fr = LANG_PAIRS[p];
    routes.push(
      entry(base, p, {
        changefreq: cf,
        priority: pr,
        ...(fr !== undefined ?
        { languages: languageAlternates(base, p, fr) } :
        {})
      })
    );
  }

  // /blog is the canonical index. Its ?lang=en / ?lang=fr views are noindex
  // duplicates of the same page, so it is listed once and without hreflang
  // alternates (Ahrefs audit 2026-12-10: indexable page missing from sitemap).
  routes.push(
    entry(base, "blog", { changefreq: "weekly", priority: 0.7 })
  );

  const frStatic: Array<
    [string, string, MetadataRoute.Sitemap[number]["changeFrequency"], number]> =
  [
    ["fr", "", "weekly", 0.9],
    ["fr/download", "download", "weekly", 0.8],
    ["fr/gestionnaire-mots-de-passe", "password-manager", "monthly", 0.8],
    ["fr/pricing", "pricing", "monthly", 0.8],
    ["fr/compare", "compare", "weekly", 0.7],
    ["fr/migrate", "migrate", "monthly", 0.6],
    ["fr/supprimer-compte", "delete-account", "weekly", 0.7],
    ["fr/mot-de-passe-oublie", "forgot-password", "weekly", 0.6],
    ["fr/testeur-robustesse-mot-de-passe", "password-strength-checker", "weekly", 0.7],
    ["fr/auto-heberge", "self-hosted", "monthly", 0.7],
    ["fr/security", "security", "monthly", 0.6],
    ["fr/privacy", "privacy", "yearly", 0.4],
    ["fr/terms", "terms", "yearly", 0.4],
    ["fr/support", "support", "monthly", 0.5],
    ["fr/about", "about", "monthly", 0.5],
];

  for (const [p, en, cf, pr] of frStatic) {
    routes.push(
      entry(base, p, {
        changefreq: cf,
        priority: pr,
        languages: languageAlternates(base, en, p)
      })
    );
  }


  // Migration pages live on the site (the /migrate/<slug> 308 to the docs is
  // excluded for these five slugs in next.config.js).
  for (const page of MIGRATION_PAGES) {
    routes.push(
      entry(base, `migrate/${page.slug}`, {
        changefreq: "monthly",
        priority: 0.7,
        languages: languageAlternates(base, `migrate/${page.slug}`, `fr/migrate/${page.slug}`)
      })
    );
    routes.push(
      entry(base, `fr/migrate/${page.slug}`, {
        changefreq: "monthly",
        priority: 0.6,
        languages: languageAlternates(base, `migrate/${page.slug}`, `fr/migrate/${page.slug}`)
      })
    );
  }

  for (const slug of competitorSlugs) {
    routes.push(
      entry(base, `compare/${slug}`, {
        changefreq: "monthly",
        priority: 0.8,
        languages: languageAlternates(base, `compare/${slug}`, `fr/compare/${slug}`)
      })
    );
    routes.push(
      entry(base, `fr/compare/${slug}`, {
        changefreq: "monthly",
        priority: 0.7,
        languages: languageAlternates(base, `compare/${slug}`, `fr/compare/${slug}`)
      })
    );
  }



  for (const slug of deleteSlugs) {
    // Dynamic per-service delete-account pages are noindex (thin/duplicate);
    // only the hub is kept in the sitemap.
    void slug;
  }


  for (const slug of forgotSlugs) {
    // Dynamic per-service forgot-password pages are noindex (thin/duplicate);
    // only the hub is kept in the sitemap.
    void slug;
  }

  return routes;
}


export function serializeSitemapXml(entries: MetadataRoute.Sitemap): string {
  const urlToXml = (e: MetadataRoute.Sitemap[number]) => {
    const parts: string[] = [`    <loc>${escapeXml(e.url)}</loc>`];
    if (e.alternates?.languages) {
      const langs: Record<string, string> = {};
      for (const [k, v] of Object.entries(e.alternates.languages)) {
        if (typeof v === "string") langs[k] = v;
      }
      const xDefault = langs["x-default"];
      delete langs["x-default"];
      for (const [hreflang, href] of Object.entries(langs)) {
        parts.push(
          `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeXml(href)}" />`
        );
      }
      if (xDefault !== undefined) {
        parts.push(
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(xDefault)}" />`
        );
      }
    }
    if (e.lastModified) {
      const lm =
      typeof e.lastModified === "string" ?
      e.lastModified :
      e.lastModified.toISOString().split("T")[0];
      parts.push(`    <lastmod>${lm}</lastmod>`);
    }
    return `  <url>\n${parts.join("\n")}\n  </url>`;
  };

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.map(urlToXml).join("\n")}
</urlset>
`;
}

function escapeXml(s: string): string {
  return s.
  replace(/&/g, "&amp;").
  replace(/</g, "&lt;").
  replace(/>/g, "&gt;").
  replace(/"/g, "&quot;").
  replace(/'/g, "&apos;");
}