import { Linking, NativeModules, Platform } from "react-native";
import type { Vault, VaultEntry } from "@vaultkeepr/core";

import { logger } from "@vaultkeepr/logger";

import { passkeysFromVault } from "./passkeyExport";







function domainFromUrl(url: string): string {
  const s = (url ?? "").trim();
  if (!s) return "";
  try {
    const u = new URL(s.startsWith("http") ? s : "https://" + s);
    return (u.hostname || s).toLowerCase();
  } catch {
    return s.toLowerCase();
  }
}

export type AutofillCredential = {url: string;username: string;password: string;title?: string;totpSecret?: string;};

function credentialsFromVault(vault: Vault): AutofillCredential[] {
  return (vault.entries as VaultEntry[]).
  filter((e) => Boolean(e.username && e.password)).
  map((e) => ({
    url: e.url ?? "",
    username: e.username ?? "",
    password: e.password ?? "",
    title: domainFromUrl(e.url ?? "") || "VaultKeepR",
    ...(e.totpSecret ? { totpSecret: e.totpSecret } : {})
  }));
}

type AutofillStore = {
  saveCredentials(json: string): boolean;
  clearCredentials(): void;
  hasCredentials(): boolean;
  isAutofillActive(): boolean;
  openAutofillSettings(): void;
  savePasskeys?(json: string): boolean;
  clearPasskeys?(): void;
  hasPasskeys?(): boolean;
  becomeCredentialProvider?(): boolean;
};

let _store: AutofillStore | null | undefined;
function autofillStore(): AutofillStore | null {
  if (Platform.OS !== "android") return null;
  if (_store === undefined) {
    try {
      _store = require("autofill-store") as AutofillStore;
    } catch {
      _store = null;
    }
  }
  return _store;
}

export async function exportCredentialsToAutofill(vault: Vault): Promise<void> {
  const credentials = credentialsFromVault(vault);

  if (Platform.OS === "android") {
    const store = autofillStore();
    if (!store) return;
    try {
      store.saveCredentials(JSON.stringify(credentials));
    } catch (e) {
      logger.warn("[autofill] export failed:", e);
    }
    // Passkeys go to their own store (separate key) so the credential provider
    // service can read them without touching the password cache format.
    if (store.savePasskeys) {
      try {
        store.savePasskeys(JSON.stringify(passkeysFromVault(vault.entries)));
      } catch (e) {
        logger.warn("[autofill] passkey export failed:", e);
      }
    }
    return;
  }

  if (Platform.OS !== "ios") return;
  const module = NativeModules.CredentialIdentityStoreModule;
  if (!module?.saveCredentialIdentities) {
    if (__DEV__) logger.warn("[autofill] CredentialIdentityStoreModule non disponible");
    return;
  }

  if (credentials.length === 0) {
    await module.saveCredentialIdentities([]);
    return;
  }

  const identities = credentials.map((c) => ({
    serviceIdentifier: domainFromUrl(c.url) || c.url || c.username,
    user: c.username,
    recordIdentifier: `vk-${c.url}|${c.username}`,
    url: c.url,
    title: c.title,
    username: c.username,
    password: c.password,
    ...(c.totpSecret ? { totpSecret: c.totpSecret } : {})
  }));

  try {
    await module.saveCredentialIdentities(identities);
  } catch (e) {
    logger.warn("[autofill] export failed:", e);
  }
}

export async function clearAutofillCredentials(): Promise<void> {
  if (Platform.OS === "android") {
    const store = autofillStore();
    store?.clearCredentials();
    store?.clearPasskeys?.();
    return;
  }
  const module = NativeModules.CredentialIdentityStoreModule;
  if (!module?.saveCredentialIdentities) return;
  try {
    await module.saveCredentialIdentities([]);
  } catch {

  }
}

export async function isAutofillActiveStatus(): Promise<boolean | null> {
  if (Platform.OS !== "android") return null;
  const store = autofillStore();
  if (!store) return null;
  try {
    return store.isAutofillActive();
  } catch {
    return false;
  }
}

export async function openAutofillSettings(): Promise<void> {
  if (Platform.OS !== "android") return;
  const store = autofillStore();
  if (store) {
    try {
      store.openAutofillSettings();
      return;
    } catch {
    }
  }
  const actions = [
    "android.settings.REQUEST_SET_AUTOFILL_SERVICE",
    "android.settings.SETTINGS"
  ];
  for (const action of actions) {
    try {
      await Linking.sendIntent(action);
      return;
    } catch {
    }
  }
  logger.warn("[autofill] impossible d'ouvrir les settings");
}

/** Android 14+: opens the dialog to make VaultKeepR the credential provider (passkeys). */
export async function becomeCredentialProvider(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  const store = autofillStore();
  if (store?.becomeCredentialProvider) {
    try {
      return store.becomeCredentialProvider();
    } catch {
      // fall through to the intent
    }
  }
  try {
    await Linking.sendIntent("android.settings.REQUEST_CREATE_CREDENTIAL_PROVIDER");
    return true;
  } catch {
    logger.warn("[passkeys] impossible d'ouvrir les settings credential provider");
    return false;
  }
}