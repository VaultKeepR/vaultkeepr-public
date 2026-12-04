/**
 * Environment of the passage to a key, built from this device's data (see passageClient.ts).
 * The legacy owner is the password identity already derived at unlock: nothing is derived here.
 */
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { computeSmartAccountAddress, type PassageEnv } from "@vaultkeepr/smart-account";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { API_BASE_URL } from "./cidPointer";
import { generateSecretKey, setStoredSecretKey } from "../storage/secretKeyStorage";
import { readPendingKey, writePendingKey, clearPendingKey } from "../storage/pendingKeyStorage";

/** The owner that signs legacy requests: the password identity (EOA). */
export interface LegacyOwner {
  address: string;
  signMessage(args: { message: string }): Promise<string>;
}

function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildPassageEnv(legacyOwner: LegacyOwner): PassageEnv {
  return {
    apiBase: API_BASE_URL,
    fetch,
    legacyAddress: legacyOwner.address,
    signLegacy: (message) => legacyOwner.signMessage({ message }),
    signWithKey: async (secretKey, message) => {
      const account = await getHiddenWalletFromSecretKey(secretKey);
      return account.signMessage({ message });
    },
    smartAccountOf: async (secretKey) => {
      const account = await getHiddenWalletFromSecretKey(secretKey);
      return computeSmartAccountAddress(account);
    },
    formatDelegation: (sessionId, expiryTimestamp) =>
      formatAutosaveDelegationMessage(sessionId, expiryTimestamp),
    newSecretKey: () => generateSecretKey(),
    newSessionId: () => randomHex(16),
    now: () => Date.now(),
    pending: { read: readPendingKey, write: writePendingKey, clear: clearPendingKey },
    // The pending key is cleared by passageClient after activation succeeds.
    activate: (secretKey) => setStoredSecretKey(secretKey),
  };
}
