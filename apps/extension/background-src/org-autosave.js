
import { logger } from "@vaultkeepr/logger";

export const ORG_AUTOSAVE_PREFS_KEY = "vkOrgAutoSavePrefs";
export const PENDING_ORG_SAVE_KEY = "vkPendingOrgSave";
export const ORG_ENTRIES_KEY = "orgEntries";
export const ORG_DOMAINS_KEY = "orgDomains";




export function resolveAutosaveTarget({ prefs, isWhitelisted }) {
  if (!prefs || typeof prefs !== "object") return { target: "personal" };
  if (prefs.enabled !== true || !prefs.vaultId) return { target: "personal" };
  if (isWhitelisted !== true) return { target: "personal" };
  return { target: "org", vaultId: prefs.vaultId };
}


export async function sessionGet(key) {
  try {
    const data = await chrome.storage.session.get(key);
    return data?.[key];
  } catch (e) {
    logger.warn("[org-autosave] sessionGet failed:", e?.message || String(e));
    return undefined;
  }
}

export async function sessionSet(key, value) {
  await chrome.storage.session.set({ [key]: value });
}

export async function readPendingOrgSave() {
  const pending = await sessionGet(PENDING_ORG_SAVE_KEY);
  return pending && typeof pending === "object" && Array.isArray(pending.payload) ?
  pending :
  null;
}

export async function stagePendingOrgSave(pending) {
  await sessionSet(PENDING_ORG_SAVE_KEY, pending);
}

export async function clearPendingOrgSave() {
  try {
    await chrome.storage.session.remove(PENDING_ORG_SAVE_KEY);
  } catch {}
}


export function buildOrgEntriesFromPayloads(payloads) {
  if (!Array.isArray(payloads)) return [];
  return payloads.
  filter((p) => p && typeof p === "object").
  map((p) => ({
    id: `org-auto-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    url: typeof p.url === "string" ? p.url : "",
    username: typeof p.username === "string" ? p.username : "",
    password: typeof p.password === "string" ? p.password : "",
    notes: typeof p.notes === "string" ? p.notes : undefined,
    totpSecret: typeof p.totpSecret === "string" ? p.totpSecret : undefined,
    favorite: false,
    tags: []
  }));
}
