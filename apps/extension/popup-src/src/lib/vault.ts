import type { VaultEntry } from "../types";
import { migrateEntries } from "./entries";

function isVaultKeeperTab(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      u.hostname.includes("vaultkeepr") ||
      u.hostname.includes("vault-keeper") ||
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1");

  } catch {
    return false;
  }
}

export async function fetchVaultFromPage(): Promise<VaultEntry[] | null> {
  const tabs = await chrome.tabs.query({});
  const vaultTabs = tabs.filter((t) => isVaultKeeperTab(t.url));
  for (const tab of vaultTabs) {
    if (!tab.id) continue;
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const w = typeof window !== "undefined" ? window : null;
          return (w as unknown as {__VAULT_KEEPER_ENTRIES__?: unknown;})?.__VAULT_KEEPER_ENTRIES__ ?? null;
        },
        world: "MAIN"
      });
      const entries = results?.[0]?.result as VaultEntry[] | undefined;
      if (Array.isArray(entries)) return migrateEntries(entries);
    } catch {

    }
  }
  return null;
}