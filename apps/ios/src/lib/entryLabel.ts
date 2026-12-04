import type { VaultEntry } from "@vaultkeepr/core";
import { getEntryGroupLabel } from "@vaultkeepr/core";
import { getCardBrand, getLast4, CARD_BRAND_LABELS } from "@vaultkeepr/core";





export function getDisplaySiteName(url: string): string {
  if (!url?.trim()) return "";
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    const host = new URL(raw).hostname.replace(/^www\./, "");
    const segments = host.split(".").filter((s) => s.length > 0);


    const isIp = /^\d+(\.\d+){3}$/.test(host);

    const isLocal = segments.length >= 2 && ["local", "home", "lan", "internal", "localdomain"].includes(segments[segments.length - 1] ?? "");

    const isTld = segments.length >= 2 && !isIp;

    if (isIp || isLocal) return host;
    if (isTld) {
      const name = segments[segments.length - 2] ?? segments[0] ?? host;
      return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    }
    const first = segments[0] ?? host;
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  } catch {
    return url.length > 32 ? url.slice(0, 29) + "…" : url;
  }
}

export function getEntryTitle(entry: VaultEntry): string {
  const folder = entry.folder || "identifiants";
  if (folder === "cartes") return entry.username || "Carte";
  if (folder === "api") {
    return entry.title?.trim() || entry.username?.trim() ||
      (entry.url?.trim() ? getDisplaySiteName(entry.url) : "Clé API");
  }
  if (folder === "notes") return entry.username?.trim() || "Sans titre";
  if (folder === "identites") {
    try {
      const data = entry.notes ? JSON.parse(entry.notes) : {};
      const first = data.firstName ?? "";
      const last = data.lastName ?? "";
      if (first || last) return [first, last].filter(Boolean).join(" ").trim() || entry.username || "Identité";
      return entry.username || "Identité";
    } catch {
      return entry.username || "Identité";
    }
  }
  if (entry.url?.trim()) return getDisplaySiteName(entry.url);
  return entry.username?.trim() || "Sans nom";
}

export { getEntryGroupLabel };

export function getCardLast4(entry: VaultEntry): string {
  if ((entry.folder || "") !== "cartes") return "";
  try {
    const data = entry.notes ? JSON.parse(entry.notes) : {};
    return data.last4 || getLast4(entry.password || "");
  } catch {
    return getLast4(entry.password || "");
  }
}

export function getCardBrandLabel(entry: VaultEntry): string {
  const brand = getCardBrand(entry.password || "");
  return brand ? CARD_BRAND_LABELS[brand] : "Carte";
}