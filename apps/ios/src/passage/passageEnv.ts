/**
 * The passage environment of this app (PassageEnv, passageClient.ts), built from the device's data.
 * Legacy side: the password identity owner, already derived at unlock (no new derivation here).
 * Key side: the pending key, derived with the same functions as the committed key.
 */
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { computeSmartAccountAddress, isSmartAccountConfigured, type PassageEnv } from "@vaultkeepr/smart-account";
import type { LocalAccount } from "viem";
import { generateSecretKey } from "../storage/secretKeyStorage";
import { pendingKeyAdapter } from "../storage/pendingKeyStorage";
import { API_BASE_URL } from "../sync/cidPointer";

/** Random bytes as lowercase hex, from the platform CSPRNG only (no weak fallback). */
export function randomHex(byteLength: number): string {
  if (typeof globalThis.crypto?.getRandomValues !== "function") {
    throw new Error("CSPRNG unavailable: crypto.getRandomValues is required.");
  }
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface AppPassageInput {
  /** The password identity owner, as derived at unlock (the legacy owner). */
  legacyOwner: LocalAccount;
  /** Stores the committed key and refreshes the identity (see VaultContext). */
  activate: (secretKey: string) => Promise<void>;
}

export function createAppPassageEnv(input: AppPassageInput): PassageEnv {
  const { legacyOwner } = input;
  return {
    apiBase: API_BASE_URL.replace(/\/$/, ""),
    fetch: (url, init) => fetch(url, init),
    legacyAddress: legacyOwner.address,
    signLegacy: (message) => legacyOwner.signMessage({ message }),
    signWithKey: async (secretKey, message) => (await getHiddenWalletFromSecretKey(secretKey)).signMessage({ message }),
    smartAccountOf: async (secretKey) => {
      if (!isSmartAccountConfigured()) throw new Error("passage: smart account not configured");
      // Same address as createVaultSmartAccount for this owner (same kernel call), without replacing
      // its single-entry cache, which must keep the committed identity.
      return computeSmartAccountAddress(await getHiddenWalletFromSecretKey(secretKey));
    },
    formatDelegation: formatAutosaveDelegationMessage,
    newSecretKey: generateSecretKey,
    newSessionId: () => randomHex(16),
    now: () => Date.now(),
    pending: pendingKeyAdapter,
    activate: input.activate
  };
}
