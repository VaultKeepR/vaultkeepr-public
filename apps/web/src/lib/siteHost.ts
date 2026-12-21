











export type SiteKind = "marketing" | "vault-app" | "combined";

function normalizeHost(host: string): string {
  return host.split(":")[0]?.toLowerCase().trim() ?? "";
}

export function getSiteKindFromHost(host: string): SiteKind {
  const h = normalizeHost(host);
  const appHost = (process.env.NEXT_PUBLIC_APP_HOSTNAME || "").toLowerCase().trim();
  const landRaw =
  process.env.NEXT_PUBLIC_LANDING_HOSTNAMES ||
  process.env.NEXT_PUBLIC_LANDING_HOSTNAME ||
  "";
  const landingList = landRaw.
  split(",").
  map((s) => s.trim().toLowerCase()).
  filter(Boolean);

  if (!appHost && landingList.length === 0) {
    return "combined";
  }

  if (appHost && h === appHost) {
    return "vault-app";
  }

  for (const l of landingList) {
    if (h === l || h === `www.${l}`) {
      return "marketing";
    }
  }

  return "combined";
}


export function getLandingOrigin(): string {
  const o = (process.env.NEXT_PUBLIC_LANDING_ORIGIN || "").replace(/\/$/, "");
  return o;
}


function ensureAbsoluteOrigin(raw: string): string {
  const s = raw.replace(/\/$/, "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  const hostOnly = s.replace(/^\/\//, "").split("/")[0] ?? s;
  const h = hostOnly.toLowerCase();
  const proto =
  h.startsWith("localhost") || h.startsWith("127.") ? "http" : "https";
  return `${proto}://${hostOnly}`;
}


export function getVaultOrigin(): string {
  const o = (process.env.NEXT_PUBLIC_VAULT_ORIGIN || "").replace(/\/$/, "").trim();
  if (o) return ensureAbsoluteOrigin(o);
  return "https://vault.vaultkeepr.xyz";
}

export function getAppOrigin(): string {  const trim = (s: string) => s.replace(/\/$/, "").trim();
  const candidates = [
  trim(process.env.NEXT_PUBLIC_APP_ORIGIN || ""),
  trim(process.env.NEXT_PUBLIC_APP_URL || "")];

  for (const c of candidates) {
    if (c) return ensureAbsoluteOrigin(c);
  }
  const host = (process.env.NEXT_PUBLIC_APP_HOSTNAME || "").trim().toLowerCase();
  if (host) {
    const hostOnly = host.split(":")[0] ?? host;
    const proto =
    hostOnly.startsWith("localhost") || hostOnly.startsWith("127.") ? "http" : "https";
    return `${proto}://${hostOnly}`;
  }
  return "";
}


export function getMarketingEntryHref(): string {
  const land = getLandingOrigin();
  if (land) return `${land}/`;
  return "/landing";
}