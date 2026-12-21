import { getDomain } from "tldts";
import {
  DOMAIN_TO_ICON,
  HOST_TO_ICON,
  SITE_ICONS,
  type SiteIconEntry,
  type SiteIconPart
} from "./generated";

export type { SiteIconEntry, SiteIconPart };
export { DOMAIN_TO_ICON, HOST_TO_ICON, SITE_ICONS };

export interface SiteIcon {
  slug: string;
  title: string;
  viewBox: string;
  parts: { d: string; fill: string }[];
  color: string;
}

export const AVATAR_COLORS = [
  "#5469D4", "#0EA5A4", "#B45309", "#BE185D", "#059669",
  "#7C3AED", "#DB2777", "#D97706", "#2563EB", "#16A34A",
  "#DC2626", "#0891B2", "#4F46E5", "#CA8A04", "#9333EA"
];

export function extractDomain(url: string): string {
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function getAvatarColor(domain: string): string {
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = hash * 31 + domain.charCodeAt(i) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getInitial(title: string): string {
  return (title.charAt(0) || "?").toUpperCase();
}

/**
 * Parses an entry URL/host into a lowercase ASCII hostname.
 * Accepts missing schemes, ports, paths and queries; rejects non-http(s)
 * schemes, credentials-only/obfuscated inputs, spaces and IP literals.
 */
export function extractHostname(raw?: string | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return null;
  let candidate = trimmed;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    const schemeLike = /^([a-z][a-z0-9+.-]*):(.*)$/i.exec(candidate);
    if (schemeLike && !/^\d+(?:[/?#]|$)/.test(schemeLike[2])) return null;
    candidate = `https://${candidate}`;
  }
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || host.length > 253) return null;
  if (host.startsWith("[") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return null;
  return host;
}

export function getRegistrableDomain(raw?: string | null): string | null {
  const host = extractHostname(raw);
  if (!host || !host.includes(".")) return null;
  const domain = getDomain(host, { allowPrivateDomains: false });
  return domain || null;
}

/**
 * Strict bundled lookup: exact host alias or exact registrable domain (eTLD+1).
 * No suffix/substring matching; IDN/punycode labels never map implicitly.
 */
export function findIconSlug(raw?: string | null): string | null {
  const host = extractHostname(raw);
  if (!host || !host.includes(".")) return null;
  if (host.split(".").some((label) => label.startsWith("xn--"))) return null;
  const hostSlug = HOST_TO_ICON[host];
  if (hostSlug && SITE_ICONS[hostSlug]) return hostSlug;
  const domain = getDomain(host, { allowPrivateDomains: false });
  if (!domain) return null;
  const slug = DOMAIN_TO_ICON[domain];
  return slug && SITE_ICONS[slug] ? slug : null;
}

export function getSiteIcon(raw?: string | null): SiteIcon | null {
  const slug = findIconSlug(raw);
  if (!slug) return null;
  const entry = SITE_ICONS[slug];
  if (!entry) return null;
  const [title, viewBox, parts] = entry;
  const mapped = parts.map(([d, fill]) => ({ d, fill }));
  return { slug, title, viewBox, parts: mapped, color: mapped[0]?.fill || "#4B5563" };
}
