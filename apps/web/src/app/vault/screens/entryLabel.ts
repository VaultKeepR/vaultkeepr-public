import type { VaultEntry } from "@vaultkeepr/core";

export function getDisplaySiteName(url: string): string {
  if (!url?.trim()) return "";
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    const host = new URL(raw).hostname.replace(/^www\./, "");
    const segments = host.split(".").filter((s) => s.length > 0);
    const isIp = /^\d+(\.\d+){3}$/.test(host);
    const isLocal =
      segments.length >= 2 &&
      ["local", "home", "lan", "internal", "localdomain"].includes(segments[segments.length - 1] ?? "");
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
  if (entry.title?.trim()) return entry.title.trim();
  const folder = (entry.folder || "identifiants").replace(/^builtin-/, "");
  if (folder === "cartes") return entry.username;
  if (folder === "notes") return entry.username?.trim() || "";
  if (folder === "identites") {
    try {
      const data = entry.notes ? JSON.parse(entry.notes) : {};
      const first = data.firstName ?? "";
      const last = data.lastName ?? "";
      if (first || last) return [first, last].filter(Boolean).join(" ").trim() || entry.username || "";
      return entry.username || "";
    } catch {
      return entry.username || "";
    }
  }
  const primaryUrl = entry.urls?.[0]?.uri?.trim() || entry.url?.trim() || "";
  if (primaryUrl) return getDisplaySiteName(primaryUrl);
  return entry.username?.trim() || "";
}
