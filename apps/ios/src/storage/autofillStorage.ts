import { NativeModules, Platform } from "react-native";
import type { PasskeyEntry, Vault, VaultEntry } from "@vaultkeepr/core";

import { logger } from "@vaultkeepr/logger";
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

export type AutofillCredential = {url: string;username: string;password: string;totpSecret?: string;};

function credentialsFromVault(vault: Vault): AutofillCredential[] {
  return (vault.entries as VaultEntry[]).
  filter((e) => Boolean(e.username && e.password)).
  map((e) => ({
    url: e.url ?? "",
    username: e.username ?? "",
    password: e.password ?? "",
    ...(e.totpSecret ? { totpSecret: e.totpSecret } : {})
  }));
}


export async function setBiometricAutofillRequired(required: boolean): Promise<void> {
  if (Platform.OS !== "ios") return;
  try {
    NativeModules.CredentialIdentityStoreModule?.setBiometricRequirement?.(required);
  } catch {

  }
}

export async function isBiometricAutofillRequired(): Promise<boolean> {
  if (Platform.OS !== "ios") return true;
  const module = NativeModules.CredentialIdentityStoreModule;
  if (!module?.getBiometricRequirement) return true;
  return new Promise<boolean>((resolve) => {
    try {
      module.getBiometricRequirement((value: unknown) => {
        const v = Array.isArray(value) ? value[0] : value;
        resolve(v !== false);
      });
    } catch {
      resolve(true);
    }
  });
}

// Payload passkey consommé par CredentialIdentityStoreModule (identités clavier)
// et par l'extension CredentialProvider (signature d'assertion WebAuthn).
export type AutofillPasskey = {
  type: "passkey";
  serviceIdentifier: string;
  user: string;
  recordIdentifier: string;
  rpId: string;
  credentialId: string;
  userHandle: string;
  privateKeyHex: string;
};

function passkeysFromVault(vault: Vault): AutofillPasskey[] {
  return (vault.entries as VaultEntry[]).
  filter((e) => (e as { type?: string }).type === "passkey").
  map((e) => {
    const pk = e as PasskeyEntry;
    if (!pk.rpId || !pk.credentialId || !pk.privateKeyHex) return null;
    return {
      type: "passkey" as const,
      serviceIdentifier: pk.rpId,
      user: pk.userName || pk.username,
      recordIdentifier: `vk-pk-${pk.credentialId}`,
      rpId: pk.rpId,
      credentialId: pk.credentialId,
      userHandle: pk.userId,
      privateKeyHex: pk.privateKeyHex
    };
  }).
  filter((x): x is AutofillPasskey => x !== null);
}

export async function exportCredentialsToAutofill(vault: Vault): Promise<void> {
  if (Platform.OS !== "ios") return;

  const module = NativeModules.CredentialIdentityStoreModule;
  if (!module?.saveCredentialIdentities) {
    logger.warn("[autofill] CredentialIdentityStoreModule non disponible");
    return;
  }

  const credentials = credentialsFromVault(vault);
  const passkeys = passkeysFromVault(vault);
  if (credentials.length === 0 && passkeys.length === 0) {
    await module.saveCredentialIdentities([]);
    return;
  }

  const identities: Array<Record<string, unknown>> = credentials.map((c) => ({
    serviceIdentifier: domainFromUrl(c.url) || c.url || c.username,
    user: c.username,
    recordIdentifier: `vk-${c.url}|${c.username}`,
    url: c.url,
    username: c.username,
    password: c.password,
    ...(c.totpSecret ? { totpSecret: c.totpSecret } : {})
  }));
  identities.push(...passkeys);

  try {
    await module.saveCredentialIdentities(identities);
  } catch (e) {
    logger.warn("[autofill] export failed:", e);
  }
}


export async function clearAutofillCredentials(): Promise<void> {
  if (Platform.OS !== "ios") return;
  const module = NativeModules.CredentialIdentityStoreModule;
  if (!module?.saveCredentialIdentities) return;
  try {
    await module.saveCredentialIdentities([]);
  } catch {

  }
}