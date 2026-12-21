const EN_TO_FR: Record<string, string> = {
  "/forgot-password": "/fr/mot-de-passe-oublie",
  "/delete-account": "/fr/supprimer-compte",
  "/password-manager": "/fr/gestionnaire-mots-de-passe",
  "/password-strength-checker": "/fr/testeur-robustesse-mot-de-passe"
};

const FR_TO_EN: Record<string, string> = Object.fromEntries(
  Object.entries(EN_TO_FR).map(([en, fr]) => [fr.slice(3), en])
);

// Sub-pages such as /delete-account/<service> keep their trailing segments, so the
// locale switch lands on /fr/supprimer-compte/<service> instead of a 404.
function mapPrefix(base: string, table: Record<string, string>): string | undefined {
  for (const [from, to] of Object.entries(table)) {
    if (base === from) return to;
    if (base.startsWith(`${from}/`)) return `${to}${base.slice(from.length)}`;
  }
  return undefined;
}

/**
 * Blog language switch. The blog is a single English path with a `lang`
 * filter, so the FR switch must land on the filtered list: a /fr/blog URL only
 * redirects back to /blog, and a switch that returns the current page is a
 * dead control (audit of 2026-12-10, item 2).
 */
export function blogLangHref(target: "en" | "fr"): string {
  return target === "fr" ? "/blog?lang=fr" : "/blog?lang=en";
}

export function localizedPath(pathname: string, target: "en" | "fr"): string {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const isFr = clean === "/fr" || clean.startsWith("/fr/");
  const base = isFr ? clean.slice(3) || "/" : clean;
  if (target === "fr") {
    // The blog is English-only: never send FR visitors to a /fr/blog URL that
    // only exists to redirect back to /blog. Every blog path resolves to the
    // French list filter, including an article without a French twin.
    if (base === "/blog" || base.startsWith("/blog/")) return blogLangHref("fr");
    if (isFr) return clean;
    return mapPrefix(base, EN_TO_FR) ?? (base === "/" ? "/fr" : `/fr${base}`);
  }
  return isFr ? mapPrefix(base, FR_TO_EN) ?? base : base;
}
