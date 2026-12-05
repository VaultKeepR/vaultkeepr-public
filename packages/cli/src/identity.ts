import {
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  type PairPayload
} from "@vaultkeepr/core";
import { readTextFileOrNull, writePrivateFile } from "./config";
import { stripTrailingSlashes } from "./text";

/**
 * What the CLI needs to be a vault client: the vault password received from the
 * phone (never typed in the terminal), the account secret key when the phone
 * has one, and the sync parameters. Stored owner-only (600) in `identity.json`.
 */
export interface PairedIdentity {
  version: 1;
  /** Owner EOA the pointer, the proofs and the sync payload key are keyed on, lowercase. */
  address: string;
  authType: "password" | "passkey";
  masterPassword: string;
  secretKey?: string;
  walletAddress?: string;
  licenseKey?: string;
  apiBase: string;
  deviceName: string;
  pairedAt: number;
}

export interface VaultAccount {
  address: string;
  signMessage(input: { message: string }): Promise<string>;
}

const ADDRESS_RE = /^0x[0-9a-f]{40}$/;

export function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

function validOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/**
 * Turns the sealed `PairPayload` into the stored identity. The address is
 * derived from the account key, never read from the payload: it is what the
 * pointer and the sync payload are keyed on.
 */
export async function identityFromPairPayload(
  payload: PairPayload,
  options: { apiBase: string; deviceName: string; pairedAt?: number }
): Promise<PairedIdentity> {
  if (typeof payload.masterPassword !== "string" || payload.masterPassword === "") {
    throw new Error("pair payload without a vault master password");
  }
  const secretKey = validOptionalString(payload.secretKey);
  if (!secretKey && payload.authType === "passkey") {
    throw new Error(
      "pair payload without a secret key: a passkey account cannot be read in a terminal"
    );
  }
  const account = await accountForMaterial(payload.masterPassword, secretKey);
  return {
    version: 1,
    address: normalizeAddress(account.address),
    authType: payload.authType,
    masterPassword: payload.masterPassword,
    secretKey,
    walletAddress: validOptionalString(payload.walletAddress),
    licenseKey: validOptionalString(payload.licenseKey),
    apiBase: stripTrailingSlashes(options.apiBase),
    deviceName: options.deviceName,
    pairedAt: options.pairedAt ?? Date.now()
  };
}

/**
 * The account wallet for one key material pair. Secret key first, exactly like
 * the extension and the mobile clients (`getSyncHiddenWallet`): a stored secret
 * key is the identity, the password only unlocks it.
 */
async function accountForMaterial(
  masterPassword: string,
  secretKey: string | undefined
): Promise<VaultAccount> {
  if (secretKey) {
    return await getHiddenWalletFromSecretKey(secretKey);
  }
  return await getHiddenWalletFromPassword(masterPassword);
}

/** The signing account of a paired identity (proofs, pointer writes). */
export async function accountForIdentity(identity: PairedIdentity): Promise<VaultAccount> {
  return await accountForMaterial(identity.masterPassword, identity.secretKey);
}

/**
 * Key material sealing the sync payload and the local vault file: the secret
 * key when the account has one, the password otherwise (same rule as
 * `deriveSyncPayloadKey` in the extension and `ipfsSync.ts` on mobile).
 */
export function payloadKeyMaterial(identity: PairedIdentity): string {
  return identity.secretKey ?? identity.masterPassword;
}

export function parseIdentity(json: string): PairedIdentity {
  const data = JSON.parse(json) as Partial<PairedIdentity> | null;
  if (
    typeof data !== "object" ||
    data === null ||
    data.version !== 1 ||
    typeof data.address !== "string" ||
    !ADDRESS_RE.test(normalizeAddress(data.address)) ||
    typeof data.masterPassword !== "string" ||
    data.masterPassword === "" ||
    (data.authType !== "password" && data.authType !== "passkey") ||
    typeof data.apiBase !== "string" ||
    typeof data.pairedAt !== "number"
  ) {
    throw new Error("invalid identity file: run `vaultkeepr pair` again");
  }
  return {
    version: 1,
    address: normalizeAddress(data.address),
    authType: data.authType,
    masterPassword: data.masterPassword,
    secretKey: validOptionalString(data.secretKey),
    walletAddress: validOptionalString(data.walletAddress),
    licenseKey: validOptionalString(data.licenseKey),
    apiBase: data.apiBase,
    deviceName: typeof data.deviceName === "string" ? data.deviceName : "vaultkeepr",
    pairedAt: data.pairedAt
  };
}

export async function saveIdentity(path: string, identity: PairedIdentity): Promise<void> {
  await writePrivateFile(path, `${JSON.stringify(identity)}\n`);
}

/** Loads the paired identity, or null when this machine was never paired. */
export async function loadIdentity(path: string): Promise<PairedIdentity | null> {
  const raw = await readTextFileOrNull(path);
  if (raw === null) return null;
  return parseIdentity(raw);
}