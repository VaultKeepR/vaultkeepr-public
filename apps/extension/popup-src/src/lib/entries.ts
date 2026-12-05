import type { VaultEntry } from "../types";
import type { Identity } from "../types";
import { DEFAULT_GROUP } from "../types";
import {
  getCardBrand,
  getLast4,
  CARD_BRAND_LABELS } from
"./cards";
export { maskCardNumber } from "./cards";

export interface CardData {
  id: string;
  brand: ReturnType<typeof getCardBrand>;
  last4: string;
  expiry: string;

  cvv?: string;
  cardholderName: string;
  cardTitle: string;
  fullNumber: string;
}




function looksLikeSeedPhrase(text: string): boolean {
  if (!text) return false;
  const trimmed = text.trim().toLowerCase();
  const words = trimmed.split(/\s+/);
  if (words.length !== 12 && words.length !== 15 && words.length !== 18 && words.length !== 21 && words.length !== 24) return false;
  return words.every((w) => /^[a-z]+$/.test(w));
}




function looksLikeNoteEntry(e: VaultEntry): boolean {
  const hasUrl = !!e.url?.trim();
  const hasUsername = !!e.username?.trim();
  const hasPassword = !!e.password?.trim();
  const hasNotes = !!e.notes?.trim();
  if (!hasUrl && !hasUsername && !hasPassword && hasNotes) return true;
  if (!hasUrl && !hasPassword && hasUsername && !hasNotes) {
    const u = e.username.trim();
    if (u.split(/\s+/).length >= 3 && !u.includes("@") && !u.includes(".")) return true;
  }
  return false;
}

export function normalizeFolderName(folder: string | undefined | null): string {
  return (folder || "").
  toLowerCase().
  normalize("NFD").
  replace(/[\u0300-\u036f]/g, "").
  trim();
}

export function isIdentityFolder(folder: string | undefined | null): boolean {
  const f = normalizeFolderName(folder);
  return f === "identites" || f === "identity" || f === "identities";
}

export function stableEntryId(d: Partial<VaultEntry>): string {
  const s = [d.url, d.username, d.password, d.notes, d.folder].
  map((v) => v == null ? "" : String(v)).
  join("|");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "id-" + (h >>> 0).toString(36);
}

function migrateOne(e: VaultEntry): VaultEntry {
  const group = (e.folder || DEFAULT_GROUP) as string;

  if (isIdentityFolder(group)) {
    return group === "identites" ? e : { ...e, folder: "identites" };
  }
  // Known builtin groups are kept as-is: their shape is decided by their own
  // editor, never by the legacy heuristics below. "api" is the 6th category
  // (API key: label in `title`, secret in `password`, service URL in `url`).
  if (group === "notes" || group === "seeds" || group === "cartes" || group === "api") return e;
  if (group !== DEFAULT_GROUP) return e;


    if (e.url?.trim()) return e;


    let data: any = null;
    try {
      data = e.notes ? JSON.parse(e.notes) : null;
    } catch {

    }


    if (data && typeof data === "object" && ("firstName" in data || "lastName" in data)) {
      return { ...e, folder: "identites" };
    }


    if (data && typeof data === "object" && ("cardNumber" in data || "last4" in data || "expiryMonth" in data)) {
      return { ...e, folder: "cartes" };
    }


    const seedInNotes = looksLikeSeedPhrase(e.notes ?? "");
    const seedInUsername = looksLikeSeedPhrase(e.username ?? "");
    const seedInPassword = looksLikeSeedPhrase(e.password ?? "");

    if (seedInNotes || seedInUsername || seedInPassword) {
      const seed = seedInNotes ? e.notes! : seedInUsername ? e.username! : e.password!;

      let appPassword = "";
      let walletName = "";

      if (e.password && !seedInPassword) appPassword = e.password;

      if (e.username && !seedInUsername) {
        if (!appPassword) appPassword = e.username;else
        walletName = e.username;
      }
      if (e.notes && !seedInNotes) {
        if (!appPassword) appPassword = e.notes;else
        if (!walletName) walletName = e.notes;
      }

      return {
        ...e,
        folder: "seeds",
        username: "",
        password: seed,
        notes: JSON.stringify({
          walletName: walletName.slice(0, 50),
          appPassword: appPassword
        })
      };
    }


    if (data && typeof data === "object" && ("seedPhrase" in data || "mnemonic" in data || "words" in data)) {
      const seed = data.seedPhrase || data.mnemonic || data.words;
      let appPass = data.appPassword || data.password || "";
      if (!appPass && e.password && e.password !== seed) {
        appPass = e.password;
      }
      return {
        ...e,
        folder: "seeds",
        password: seed,
        username: "",
        notes: JSON.stringify({
          ...data,
          appPassword: appPass
        })
      };
    }


    if (looksLikeNoteEntry(e)) {
      if (e.password?.trim() && !e.notes?.trim() && !e.url?.trim()) {
        return { ...e, folder: "notes", notes: e.password, password: "", username: e.username || "" };
      }
      return { ...e, folder: "notes" };
    }

    return e;
}

export function migrateEntries(entries: VaultEntry[]): VaultEntry[] {
  if (!Array.isArray(entries)) return entries;
  return entries.map((e) => {
    const m = migrateOne(e);
    return m.id ? m : { ...m, id: stableEntryId(m) };
  });
}

export function entryToCard(entry: VaultEntry | null): CardData | null {
  if (!entry || (entry.folder || DEFAULT_GROUP) !== "cartes") return null;
  try {
    const data = entry.notes ? JSON.parse(entry.notes) : {};
    const brand = getCardBrand(entry.password || "");
    const last4 = data.last4 || getLast4(entry.password || "");

    let cardTitle = data.cardTitle || "";
    if (!cardTitle && entry.username) {

      const autoPattern = /^(Visa|Mastercard|American Express|Discover|Carte)\s+[•·]+\s+\d{4}$/;
      if (!autoPattern.test(entry.username)) {
        cardTitle = entry.username;
      }
    }
    return {
      id: entry.id,
      brand,
      last4,
      expiry: data.expiry || "",

      cvv: typeof data.cvv === "string" ? data.cvv : "",
      cardholderName: data.cardholderName || "",
      cardTitle,
      fullNumber: entry.password || ""
    };
  } catch {
    return null;
  }
}

export function cardToEntry(
card: {
  fullNumber: string;
  expiry?: string;
  cvv?: string;
  cardholderName?: string;
  cardTitle?: string;
  brand?: CardData["brand"];
  last4?: string;
},
id: string)
: VaultEntry {
  const last4 = getLast4(card.fullNumber);
  const brand = getCardBrand(card.fullNumber);
  const label = CARD_BRAND_LABELS[brand!] || "Carte";
  const displayName = (card.cardTitle || "").trim() || label + " •••• " + last4;
  return {
    id,
    folder: "cartes",
    url: "",
    username: displayName,
    password: card.fullNumber,
    notes: JSON.stringify({
      brand: brand || card.brand,
      last4: last4 || card.last4,
      expiry: (card.expiry || "").trim(),

      cvv: (card.cvv || "").trim(),
      cardholderName: (card.cardholderName || "").trim(),
      cardTitle: (card.cardTitle || "").trim()
    }),
    notesMasked: true
  };
}

export function entryToIdentity(entry: VaultEntry | null): Identity | null {
  if (!entry || !isIdentityFolder(entry.folder)) return null;
  let data: Record<string, string> = {};
  try {
    if (entry.notes) data = JSON.parse(entry.notes);
  } catch {}
  return {
    id: entry.id,
    firstName: data.firstName ?? "",
    lastName: data.lastName ?? "",
    civility: data.civility ?? "",
    email: data.email ?? "",
    phone: data.phone ?? "",
    birthDate: data.birthDate ?? "",
    address: data.address ?? "",
    postalCode: data.postalCode ?? "",
    city: data.city ?? "",
    country: data.country ?? ""
  };
}

export function identityToEntry(identity: Identity): VaultEntry {
  const displayName = [identity.firstName, identity.lastName].filter(Boolean).join(" ") || "Sans nom";
  return {
    id: identity.id,
    folder: "identites",
    url: "",
    username: displayName,
    password: "",
    notes: JSON.stringify({
      firstName: identity.firstName || "",
      lastName: identity.lastName || "",
      civility: identity.civility || "",
      email: identity.email || "",
      phone: identity.phone || "",
      birthDate: identity.birthDate || "",
      address: identity.address || "",
      postalCode: identity.postalCode || "",
      city: identity.city || "",
      country: identity.country || ""
    }),
    notesMasked: false
  };
}

export interface SeedData {
  walletName: string;
  appPassword?: string;
}

export function entryToSeed(entry: VaultEntry | null): SeedData | null {
  if (!entry || (entry.folder || DEFAULT_GROUP) !== "seeds") return null;
  let data: Record<string, string> = {};
  try {
    if (entry.notes) data = JSON.parse(entry.notes);
  } catch {}
  return {
    walletName: data.walletName ?? "",
    appPassword: data.appPassword ?? ""
  };
}

export function getSiteName(url: string): string {
  if (!url) return "Sans nom";
  try {
    const u = new URL(url.startsWith("http") ? url : "https://" + url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return url.slice(0, 30) + (url.length > 30 ? "…" : "");
  }
}


export function getDisplaySiteName(url: string): string {
  if (!url?.trim()) return "";
  try {
    const u = new URL(url.startsWith("http") ? url : "https://" + url);
    let host = u.hostname.replace(/^www\./, "");


    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return host;

    const segments = host.split(".").filter((s) => s.length > 0);


    if (segments.length > 2) {
      const genericSubdomains = new Set(["id", "auth", "app", "secure", "login", "my", "account", "sso"]);
      if (genericSubdomains.has(segments[0].toLowerCase())) {
        segments.shift();
      }
    }

    const first = segments[0] ?? host;
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  } catch {
    return url.length > 32 ? url.slice(0, 29) + "…" : url;
  }
}






export function getFaviconUrl(url: string): string | null {
  try {
    const u = new URL(url && url.startsWith("http") ? url : "https://" + (url || ""));
    const pageUrl = encodeURIComponent(u.href);
    const hasFaviconPermission =
      typeof chrome !== "undefined" &&
      !!chrome.runtime?.getURL;
    if (hasFaviconPermission) {
      try {
        return chrome.runtime.getURL(`/_favicon/?pageUrl=${pageUrl}&size=32`);
      } catch {
        return null;
      }
    }
    return "chrome://favicon/?size=32&pageUrl=" + pageUrl;
  } catch {
    return null;
  }
}

function uriMatchesPage(uri: string, matchType: string | undefined, pageHost: string): boolean {
  if (!uri) return false;
  try {
    const uriHost = new URL(
      uri.startsWith("http") ? uri : "https://" + uri
    ).hostname.replace(/^www\./, "").toLowerCase();

    switch (matchType) {
      case "exact":
        return pageHost === uriHost;
      case "hostname":
        return pageHost === uriHost;
      case "baseDomain":{

          if (pageHost === uriHost) return true;
          if (pageHost.endsWith("." + uriHost)) return true;
          if (uriHost.endsWith("." + pageHost)) return true;
          return false;
        }
      case "never":
        return false;
      default:

        return (
          pageHost === uriHost ||
          pageHost.endsWith("." + uriHost) ||
          uriHost.endsWith("." + pageHost));

    }
  } catch {
    return false;
  }
}

export function entryMatchesTab(entry: VaultEntry, currentTabUrl: string): boolean {
  if (!currentTabUrl) return false;
  try {
    const pageHost = new URL(currentTabUrl).hostname.replace(/^www\./, "").toLowerCase();


    if (entry.url && uriMatchesPage(entry.url, undefined, pageHost)) return true;


    const urls = (entry as VaultEntry & {urls?: Array<{uri: string; matchType?: Parameters<typeof uriMatchesPage>[1]}>}).urls;
    if (urls) {
      for (const u of urls) {
        if (uriMatchesPage(u.uri, u.matchType, pageHost)) return true;
      }
    }


    if (entry.username && entry.username.includes("@")) {
      const domain = (entry.username.split("@")[1] || "").toLowerCase();
      if (domain && (pageHost === domain || pageHost.endsWith("." + domain))) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getCurrentPageHost(currentTabUrl: string): string {
  if (!currentTabUrl) return "";
  try {
    const u = new URL(currentTabUrl);
    if (!["http:", "https:"].includes(u.protocol)) return "";
    return u.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isWebPage(currentTabUrl: string): boolean {
  if (!currentTabUrl) return false;
  try {
    const u = new URL(currentTabUrl);
    return ["http:", "https:"].includes(u.protocol);
  } catch {
    return false;
  }
}