import AsyncStorage from "@react-native-async-storage/async-storage";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import {
  armLegacyFromClient,
  type ArmBeneficiaryInput,
  type ArmLegacyClaim,
  type ArmLegacyResult,
  type LegacyRegistrationOptions,
  type SmartAccountLike,
} from "@vaultkeepr/legacy";
import { computeSmartAccountAddress } from "@vaultkeepr/smart-account";
import { encryptDeviceValue, decryptDeviceValue } from "../storage/deviceEnvelope";
import { fetchVaultCidAuthenticated } from "./cidPointer";

const API_BASE = (process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz").replace(/\/+$/, "");
const SITE_BASE = (process.env.EXPO_PUBLIC_SITE_URL || "https://vaultkeepr.xyz").replace(/\/+$/, "");

export interface DeviceArmLegacyInput {
  ownerAddress: Address;
  walletAddress: Address;
  vaultSecretKeyHex: string;
  vaultCid: string;
  delayDays: number;
  gracePeriodDays: number;
  beneficiaries: ArmBeneficiaryInput[];
  signMessage: (message: string) => Promise<string>;
  smartAccount: SmartAccountLike;
  fetchImpl?: typeof fetch;
  registration?: LegacyRegistrationOptions;
  onEnvelopeReady?: (published: { envelopeCid: string; claims: ArmLegacyClaim[] }) => void | Promise<void>;
}

export async function armLegacyOnDevice(input: DeviceArmLegacyInput): Promise<ArmLegacyResult> {
  if (!/^[0-9a-fA-F]{64}$/.test(input.vaultSecretKeyHex)) {
    throw new Error("legacyErrorNoSecretKey");
  }
  if (!input.vaultCid) throw new Error("legacyErrorNoVaultCid");
  return armLegacyFromClient({
    ownerAddress: input.ownerAddress,
    walletAddress: input.walletAddress,
    masterKey: input.vaultSecretKeyHex,
    vaultSecretKey: input.vaultSecretKeyHex,
    vaultCid: input.vaultCid,
    delayDays: input.delayDays,
    gracePeriodDays: input.gracePeriodDays,
    beneficiaries: input.beneficiaries,
    apiBaseUrl: API_BASE,
    claimBaseUrl: SITE_BASE,
    signMessage: input.signMessage,
    smartAccount: input.smartAccount,
    addressForClaimSecret: async (privateKeyHex) =>
      computeSmartAccountAddress(privateKeyToAccount(privateKeyHex as `0x${string}`)),
    fetchImpl: input.fetchImpl,
    registration: input.registration,
    onEnvelopeReady: input.onEnvelopeReady,
  });
}

export async function resolveCurrentVaultCid(address: string): Promise<string | null> {
  const remote = await fetchVaultCidAuthenticated(address);
  if (remote) return remote;
  try {
    const { getStoredCid } = await import("../storage/syncStorage");
    return await getStoredCid(address);
  } catch {
    return null;
  }
}

export interface LegacyClaimsRecord {
  envelopeCid: string;
  claims: ArmLegacyClaim[];
}

const CLAIMS_PREFIX = "vaultKeeperLegacyClaims:";
const PENDING_CLAIMS_PREFIX = "vaultKeeperLegacyPendingClaims:";

function scopedKey(prefix: string, owner: string): string {
  return `${prefix}${owner.toLowerCase()}`;
}

async function readEncryptedJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const decrypted = await decryptDeviceValue(raw);
    if (!decrypted) return null;
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

async function writeEncryptedJson(key: string, value: unknown): Promise<boolean> {
  try {
    const encrypted = await encryptDeviceValue(JSON.stringify(value));
    if (!encrypted) return false;
    await AsyncStorage.setItem(key, encrypted);
    return true;
  } catch {
    return false;
  }
}

export async function saveLegacyPendingClaims(
  owner: string,
  envelopeCid: string,
  claims: ArmLegacyClaim[]
): Promise<boolean> {
  if (!envelopeCid) return false;
  const key = scopedKey(PENDING_CLAIMS_PREFIX, owner);
  const existing = (await readEncryptedJson<Record<string, LegacyClaimsRecord>>(key)) ?? {};
  return writeEncryptedJson(key, {
    ...existing,
    [envelopeCid]: { envelopeCid, claims },
  });
}

export async function promoteLegacyClaims(
  owner: string,
  envelopeCid: string
): Promise<LegacyClaimsRecord | null> {
  const pendingKey = scopedKey(PENDING_CLAIMS_PREFIX, owner);
  const pending = (await readEncryptedJson<Record<string, LegacyClaimsRecord>>(pendingKey)) ?? {};
  const record = pending[envelopeCid];
  if (!record) return null;
  const saved = await writeEncryptedJson(scopedKey(CLAIMS_PREFIX, owner), record);
  if (!saved) return null;
  const rest = { ...pending };
  delete rest[envelopeCid];
  if (Object.keys(rest).length === 0) {
    await AsyncStorage.removeItem(pendingKey).catch(() => {});
  } else {
    await writeEncryptedJson(pendingKey, rest);
  }
  return record;
}

export async function dropLegacyPendingClaims(owner: string, envelopeCid: string): Promise<void> {
  if (!envelopeCid) return;
  const pendingKey = scopedKey(PENDING_CLAIMS_PREFIX, owner);
  const pending = (await readEncryptedJson<Record<string, LegacyClaimsRecord>>(pendingKey)) ?? {};
  if (!pending[envelopeCid]) return;
  const rest = { ...pending };
  delete rest[envelopeCid];
  if (Object.keys(rest).length === 0) {
    await AsyncStorage.removeItem(pendingKey).catch(() => {});
  } else {
    await writeEncryptedJson(pendingKey, rest);
  }
}

export async function loadLegacyClaims(owner: string): Promise<LegacyClaimsRecord | null> {
  const confirmed = await readEncryptedJson<LegacyClaimsRecord>(scopedKey(CLAIMS_PREFIX, owner));
  if (confirmed) return confirmed;
  const pending = await readEncryptedJson<Record<string, LegacyClaimsRecord>>(
    scopedKey(PENDING_CLAIMS_PREFIX, owner)
  );
  if (!pending) return null;
  const records = Object.values(pending);
  return records.length > 0 ? records[records.length - 1] : null;
}

export async function clearLegacyClaims(owner: string): Promise<void> {
  await AsyncStorage.removeItem(scopedKey(CLAIMS_PREFIX, owner)).catch(() => {});
  await AsyncStorage.removeItem(scopedKey(PENDING_CLAIMS_PREFIX, owner)).catch(() => {});
}

export function legacyArmErrorKey(error: unknown): string {
  const code = error instanceof Error ? error.message : String(error ?? "");
  switch (code) {
    case "legacyErrorNoSecretKey":
      return "legacy.errorNoSecretKey";
    case "legacyErrorNoIdentity":
      return "legacy.errorNoIdentity";
    case "legacyErrorNoVaultCid":
      return "legacy.errorNoVaultCid";
    case "legacyErrorEnvelopeUpload":
      return "legacy.errorEnvelopeUpload";
    case "legacyErrorClaimsNotSaved":
      return "legacy.errorClaimsNotSaved";
    case "legacyErrorRearmRevoked":
      return "legacy.errorRearmRevoked";
    case "legacyErrorPremiumRequired":
      return "legacy.errorPremiumRequired";
    case "legacyErrorRevocation":
      return "legacy.errorRevocation";
    case "legacyErrorVaultLocked":
      return "legacy.errorVaultLocked";
    default:
      return "legacy.errorActivation";
  }
}
