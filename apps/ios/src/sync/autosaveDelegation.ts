




import * as Keychain from "react-native-keychain";
import { Platform } from "react-native";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";

import { logger } from "@vaultkeepr/logger";
const KEYCHAIN_SERVICE = "vaultkeeper-autosave-delegation";

export interface AutosaveDelegation {
  signature: string;
  sessionId: string;
  expiryTimestamp: number;
  address: string;
}

export const DELEGATION_HOURS = 24 * 7;

export function getAutosaveDelegationSignMessage(sessionId: string, expiryTimestamp: number): string {
  return formatAutosaveDelegationMessage(sessionId, expiryTimestamp);
}

function storageKey(address: string): string {
  return `${KEYCHAIN_SERVICE}-${address.toLowerCase()}`;
}

export async function getStoredAutosaveDelegation(address: string): Promise<AutosaveDelegation | null> {
  try {
    const key = storageKey(address);
    if (__DEV__) logger.debug("[autosaveDelegation] getStored key:", key, "for address:", address.toLowerCase());
    const result = await Keychain.getGenericPassword({ service: key });
    if (result === false || !result.password) {
      if (__DEV__) logger.debug("[autosaveDelegation] getStored: pas de données Keychain pour", key);
      return null;
    }
    if (__DEV__) logger.debug("[autosaveDelegation] getStored: found data, length:", result.password.length);
    const d = JSON.parse(result.password) as AutosaveDelegation;
    if (!d?.signature || !d?.sessionId || !d?.expiryTimestamp) {
      if (__DEV__) logger.debug("[autosaveDelegation] getStored: champs manquants", Object.keys(d || {}));
      return null;
    }
    if (Date.now() >= d.expiryTimestamp * 1000) {
      if (__DEV__) logger.debug("[autosaveDelegation] getStored: délégation expirée, expiry:", new Date(d.expiryTimestamp * 1000).toISOString());
      return null;
    }
    if (d.address?.toLowerCase() !== address.toLowerCase()) {
      if (__DEV__) logger.debug("[autosaveDelegation] getStored: adresse mismatch, stored:", d.address, "vs requested:", address.toLowerCase());
      return null;
    }
    if (__DEV__) logger.debug("[autosaveDelegation] getStored: OK, expires", new Date(d.expiryTimestamp * 1000).toISOString());
    return d;
  } catch (e) {
    if (__DEV__) logger.warn("[autosaveDelegation] getStored error:", e);
    return null;
  }
}

export async function setStoredAutosaveDelegation(address: string, d: AutosaveDelegation): Promise<void> {
  try {
    const key = storageKey(address);
    const data = { ...d, address: address.toLowerCase() };
    await Keychain.setGenericPassword(key, JSON.stringify(data), {
      service: key,
      accessible: Platform.OS === "ios" ? Keychain.ACCESSIBLE.WHEN_UNLOCKED : undefined
    });
  } catch (e) {
    if (__DEV__) logger.warn("[autosaveDelegation] setStored:", e);
  }
}

export async function clearStoredAutosaveDelegation(address: string): Promise<void> {
  try {
    const key = storageKey(address);
    await Keychain.resetGenericPassword({ service: key });
  } catch {

  }
}