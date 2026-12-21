import { randomBytes } from "@noble/ciphers/utils.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { isAddress, type Address } from "viem";
import { UserOperationExecutionError } from "viem/account-abstraction";
import { createEnvelopeBundle, decryptFromBundle } from "./envelope";
import { claimPublicKey, deriveClaimPrivateKey, generateClaimLink, generateClaimSecret } from "./claimSecret";
import { deriveLegacyLatestKey } from "./latestKey";
import { registerLegacyOnChain } from "./contract";
import type { BeneficiaryInfo } from "./types";
import {
  MAX_BENEFICIARIES,
  MAX_DELAY_DAYS,
  MAX_GRACE_DAYS,
  MIN_DELAY_DAYS,
  MIN_GRACE_DAYS,
} from "./types";

// Arming publishes one real encrypted envelope, then registers it on-chain. Nothing is written on-chain unless the
// envelope exists and decrypts with the key its heir will hold, and a failed upload or a refused transaction fails
// the whole call: there is no placeholder CID and no fallback beneficiary.

export interface ArmBeneficiaryInput {
  label: string;
  email?: string;
  address?: Address;
}

export interface ArmLegacyInput {
  /** The account address that owns the legacy on-chain (the smart account address of the owner). */
  ownerAddress: Address;
  masterKey: string;
  vaultCid: string;
  /** Stable vault key that encrypts the synced payload (Argon2(secretKey, salt)); absent on old callers. */
  vaultSecretKey?: string;
  delayDays: number;
  gracePeriodDays: number;
  beneficiaries: ArmBeneficiaryInput[];
  /** Uploads the envelope bundle and returns its CID. Must throw when the upload fails. */
  upload: (data: string, meta: { latestKeys: string[] }) => Promise<string>;
  /** Called once the encrypted envelope is stored and before the registration UserOperation is sent. */
  onEnvelopeReady?: (published: { envelopeCid: string; claims: ArmLegacyClaim[] }) => void | Promise<void>;
  /** Registers the envelope CID and the beneficiary addresses on-chain. Must throw when the transaction is refused. */
  register: (envelopeCid: string, beneficiaries: Address[]) => Promise<string>;
  /** The address an heir designated by email only will control, derived from that heir's claim secret. */
  addressForClaimSecret?: (privateKeyHex: string) => Promise<Address>;
  /** Base URL of the web app, used to build the claim links shown to the owner. */
  claimBaseUrl?: string;
}

export interface ArmLegacyClaim {
  label: string;
  email?: string;
  address: Address;
  secret: string;
  claimUrl: string | null;
  designatedBy: "address" | "email";
}

export interface ArmLegacyResult {
  envelopeCid: string;
  txHash: string;
  claims: ArmLegacyClaim[];
}

export interface SmartAccountLike {
  address: Address;
  client: {
    sendUserOperation: (params: {
      calls: Array<{ to: Address; data: `0x${string}`; value: bigint }>;
    }) => Promise<`0x${string}`>;
    waitForUserOperationReceipt: (params: { hash: `0x${string}` }) => Promise<{
      success?: boolean;
      receipt: { transactionHash: `0x${string}`; blockNumber?: bigint };
    }>;
  };
}

/** A published envelope CID: non-empty, no placeholder prefix, no whitespace. */
export function isValidEnvelopeCid(cid: string): boolean {
  if (!cid) return false;
  const trimmed = cid.trim();
  if (trimmed !== cid) return false;
  if (trimmed.toLowerCase().startsWith("pending:")) return false;
  if (/\s/.test(trimmed)) return false;
  return trimmed.length >= 8;
}

/** True for a legacy registered by an earlier build, whose on-chain pointer is a placeholder, not an envelope. */
export function isPlaceholderEnvelopeCid(cid: string | null | undefined): boolean {
  return typeof cid === "string" && cid.toLowerCase().startsWith("pending:");
}

function checkArmInput(input: ArmLegacyInput): void {
  if (!isAddress(input.ownerAddress)) throw new Error("legacyErrorActivation");
  if (!input.masterKey) throw new Error("legacyErrorActivation");
  if (!input.vaultCid) throw new Error("legacyErrorActivation");
  if (input.vaultSecretKey !== undefined && !/^[0-9a-fA-F]{64}$/.test(input.vaultSecretKey)) {
    throw new Error("legacyErrorActivation");
  }
  if (!Number.isFinite(input.delayDays) || input.delayDays < MIN_DELAY_DAYS || input.delayDays > MAX_DELAY_DAYS) {
    throw new Error("legacyErrorActivation");
  }
  if (
    !Number.isFinite(input.gracePeriodDays) ||
    input.gracePeriodDays < MIN_GRACE_DAYS ||
    input.gracePeriodDays > MAX_GRACE_DAYS
  ) {
    throw new Error("legacyErrorActivation");
  }
  if (input.beneficiaries.length === 0) throw new Error("legacyErrorNoBeneficiary");
  if (input.beneficiaries.length > MAX_BENEFICIARIES) throw new Error("legacyErrorTooMany");
  for (const b of input.beneficiaries) {
    if (!b.label || !b.label.trim()) throw new Error("legacyErrorActivation");
    if (b.address && !isAddress(b.address)) throw new Error("legacyErrorInvalidAddress");
    if (!b.address && !b.email) throw new Error("legacyErrorNoBeneficiary");
  }
}

/**
 * Builds, checks, publishes and registers the legacy envelope.
 *
 * Every heir gets a claim secret. An heir designated by address keeps exactly that address on-chain and claims with
 * their own key; the envelope is encrypted for the account derived from their secret, because an address alone does
 * not reveal the public key needed to encrypt for it. An heir designated by email only is registered at the address
 * derived from their secret.
 */
export async function armLegacy(input: ArmLegacyInput): Promise<ArmLegacyResult> {
  checkArmInput(input);

  const ownerPrivateKey = bytesToHex(randomBytes(32));
  const claims: ArmLegacyClaim[] = [];
  const infos: BeneficiaryInfo[] = [];

  for (const beneficiary of input.beneficiaries) {
    const secret = generateClaimSecret();
    const privateKey = deriveClaimPrivateKey(secret);
    const publicKey = claimPublicKey(secret);

    let address: Address;
    let designatedBy: "address" | "email";
    if (beneficiary.address) {
      address = beneficiary.address;
      designatedBy = "address";
    } else {
      if (!input.addressForClaimSecret) throw new Error("legacyErrorActivation");
      address = await input.addressForClaimSecret(privateKey);
      designatedBy = "email";
    }
    if (!isAddress(address)) throw new Error("legacyErrorActivation");
    if (address.toLowerCase() === input.ownerAddress.toLowerCase()) {
      throw new Error("legacyErrorBeneficiaryIsOwner");
    }

    infos.push({ address, publicKey, label: beneficiary.label.trim() });
    claims.push({
      label: beneficiary.label.trim(),
      email: beneficiary.email,
      address,
      secret,
      claimUrl: input.claimBaseUrl ? generateClaimLink(input.claimBaseUrl, input.ownerAddress, secret, address) : null,
      designatedBy,
    });
  }

  const seen = new Set<string>();
  for (const info of infos) {
    const key = info.address.toLowerCase();
    if (seen.has(key)) throw new Error("legacyErrorDuplicateBeneficiary");
    seen.add(key);
  }

  const bundle = createEnvelopeBundle(
    ownerPrivateKey,
    infos,
    input.masterKey,
    input.vaultCid,
    input.ownerAddress,
    input.vaultSecretKey
  );

  // The envelope is checked against the key each heir will hold before anything leaves the device: a bundle that
  // does not open with that key must never be published.
  for (const info of infos) {
    const claim = claims[infos.indexOf(info)];
    const opened = decryptFromBundle(deriveClaimPrivateKey(claim.secret), info.address, bundle);
    if (
      opened.masterKey !== input.masterKey ||
      opened.vaultCid !== input.vaultCid ||
      (input.vaultSecretKey !== undefined && opened.vaultSecretKey !== input.vaultSecretKey)
    ) {
      throw new Error("legacyErrorActivation");
    }
  }

  const latestKeys = claims.map((claim) => deriveLegacyLatestKey(claim.secret));
  const envelopeCid = await input.upload(JSON.stringify(bundle), { latestKeys });
  if (!isValidEnvelopeCid(envelopeCid)) {
    throw new Error("legacyErrorEnvelopeUpload");
  }

  if (input.onEnvelopeReady) {
    await input.onEnvelopeReady({ envelopeCid, claims });
  }

  const txHash = await input.register(envelopeCid, infos.map((info) => info.address));
  if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    throw new Error("legacyErrorActivation");
  }

  return { envelopeCid, txHash, claims };
}

export type LegacyRegistrationOutcome =
  | { kind: "refused-before-submit" }
  | { kind: "confirmed-revert" }
  | { kind: "unknown" }
  | { kind: "confirmed"; blockNumber?: bigint };

export interface LegacyRegistrationOptions {
  /** May abort locally immediately before the operation is sent. */
  beforeSubmit?: () => void;
  /** Called once with the best available evidence, before returning or throwing. */
  onOutcome?: (outcome: LegacyRegistrationOutcome) => void;
}

/** Registers with a smart account while preserving evidence for cleanup of the prepared links. */
export async function registerEnvelopeStrictly(
  smartAccount: SmartAccountLike,
  envelopeCid: string,
  beneficiaries: Address[],
  delayDays: number,
  gracePeriodDays: number,
  options?: LegacyRegistrationOptions,
): Promise<string> {
  let outcome: LegacyRegistrationOutcome = { kind: "refused-before-submit" };
  const trackedAccount: SmartAccountLike = {
    address: smartAccount.address,
    client: {
      sendUserOperation: async (params) => {
        options?.beforeSubmit?.();
        outcome = { kind: "unknown" };
        try {
          return await smartAccount.client.sendUserOperation(params);
        } catch (error) {
          if (error instanceof UserOperationExecutionError &&
              (error.cause.name === "UserOperationRejectedByEntryPointError" ||
               error.cause.name === "UserOperationRejectedByPaymasterError")) {
            outcome = { kind: "refused-before-submit" };
          }
          throw error;
        }
      },
      waitForUserOperationReceipt: async (params) => {
        const result = await smartAccount.client.waitForUserOperationReceipt(params);
        if (result.receipt?.transactionHash) {
          if (result.success === false) outcome = { kind: "confirmed-revert" };
          if (result.success === true) outcome = { kind: "confirmed", blockNumber: result.receipt.blockNumber };
        }
        return result;
      },
    },
  };
  try {
    const txHash = await registerLegacyOnChain(
      trackedAccount,
      envelopeCid,
      delayDays * 86400,
      gracePeriodDays * 86400,
      beneficiaries,
      { strict: true, keepSubmittedHashOnReceiptError: true },
    );
    if (!txHash) throw new Error("legacyErrorActivation");
    return txHash;
  } finally {
    options?.onOutcome?.(outcome);
  }
}
