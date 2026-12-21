




function trimSlash(s: string): string {
  return s.replace(/\/$/, "").trim();
}

function ensureAbsoluteOrigin(raw: string): string {
  const s = trimSlash(raw);
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  const hostOnly = s.replace(/^\/\//, "").split("/")[0] ?? s;
  const h = hostOnly.toLowerCase();
  const proto =
  h.startsWith("localhost") || h.startsWith("127.") ? "http" : "https";
  return `${proto}://${hostOnly}`;
}


export function getSiteOrigin(): string {
  const site = trimSlash(process.env.NEXT_PUBLIC_SITE_URL || "");
  if (site) return ensureAbsoluteOrigin(site);

  const land = trimSlash(process.env.NEXT_PUBLIC_LANDING_ORIGIN || "");
  if (land) return ensureAbsoluteOrigin(land);

  const app =
  trimSlash(process.env.NEXT_PUBLIC_APP_URL || "") ||
  trimSlash(process.env.NEXT_PUBLIC_APP_ORIGIN || "");
  if (app) return ensureAbsoluteOrigin(app);

  const vercel = process.env.VERCEL_URL?.replace(/^https?:\/\//, "").trim();
  if (process.env.NODE_ENV === "production") {
    return "https://vaultkeepr.xyz";
  }
  return "http://localhost:3000";
}

export function getMetadataBase(): URL {
  return new URL(`${getSiteOrigin()}/`);
}

/**
 * Prefix `origin` on a site-relative path, and leave an already absolute URL
 * untouched. Managed blog posts store their cover as a full URL while repo
 * posts store a relative file name; blindly concatenating produced
 * `https://vaultkeepr.xyzhttps://vaultkeepr.xyz/og/...` in the Article JSON-LD.
 */
export function toAbsoluteUrl(pathOrUrl: string, origin?: string): string {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith("//")) {
    return pathOrUrl;
  }
  const base = (origin ?? getSiteOrigin()).replace(/\/$/, "");
  return `${base}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}
