import { getHiddenWalletFromPassword, getHiddenWalletFromSecretKey, isAccountKeyText } from "@vaultkeepr/core";
import { getAddress, type Address, type LocalAccount } from "viem";
import { computeSmartAccountAddress } from "../../../../../packages/smart-account/src/kernel";
import "./argon2Setup";

const SECRET_KEY_LENGTH_BYTES = 32;
const SECRET_KEY_HEX_RE = /^[0-9a-f]{64}$/;

export function generateVaultSecretKey(): string {
  const bytes = new Uint8Array(SECRET_KEY_LENGTH_BYTES);
  if (typeof globalThis.crypto?.getRandomValues !== "function") {
    throw new Error("csprng-unavailable");
  }
  globalThis.crypto.getRandomValues(bytes);
  let hex = "";
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, "0");
  }
  return hex;
}

export function isValidVaultSecretKey(key: string): boolean {
  return typeof key === "string" && SECRET_KEY_HEX_RE.test(key);
}

export async function deriveWebLocalIdentityAccount(
  password: string,
  secretKey: string
): Promise<LocalAccount> {
  if (typeof secretKey !== "string" || !isAccountKeyText(secretKey)) {
    throw new Error("web-local-identity-invalid-secret-key");
  }
  return getHiddenWalletFromSecretKey(secretKey);
}

export async function deriveWebLocalIdentityAccountFromSecretKey(
  secretKey: string
): Promise<LocalAccount> {
  if (typeof secretKey !== "string" || !isAccountKeyText(secretKey)) {
    throw new Error("web-local-identity-invalid-secret-key");
  }
  return getHiddenWalletFromSecretKey(secretKey);
}

export async function deriveWebLocalIdentity(
  password: string,
  secretKey: string
): Promise<{ ownerAddress: string; aaAddress: Address | null }> {
  const account = await deriveWebLocalIdentityAccount(password, secretKey);
  const ownerAddress = getAddress(account.address);
  try {
    const aaAddress = await computeSmartAccountAddress(account);
    return { ownerAddress, aaAddress };
  } catch {
    return { ownerAddress, aaAddress: null };
  }
}