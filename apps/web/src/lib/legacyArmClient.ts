import { armLegacy, envelopeCidFor, registerEnvelopeStrictly, type ArmBeneficiaryInput, type ArmLegacyResult } from "@vaultkeepr/legacy";
import type { LegacyRegistrationOptions, SmartAccountLike } from "@vaultkeepr/legacy";
import { computeSmartAccountAddress } from "@vaultkeepr/smart-account";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { formatProofMessage } from "./proofMessage";

/** Content identifier of the bundle bytes: the `sha256-…` value the envelope route checks and the chain stores. */
export function bundleCid(bundle: string): string {
  return envelopeCidFor(bundle);
}

export interface ArmWebLegacyInput {
  ownerAddress: Address;
  walletAddress: Address;
  masterKeyHex: string;
  /** Stable vault key used to encrypt the synced payload; the heir derives Argon2(vaultSecretKey, salt). */
  vaultSecretKeyHex: string;
  vaultCid: string;
  delayDays: number;
  gracePeriodDays: number;
  beneficiaries: ArmBeneficiaryInput[];
  signMessage: (message: string) => Promise<string>;
  smartAccount: SmartAccountLike;
  appUrl: string;
  registration?: LegacyRegistrationOptions;
  /** Saves the freshly built claims durably before the register UserOperation is sent. */
  onEnvelopeReady?: (published: { envelopeCid: string; claims: ArmLegacyResult["claims"] }) => void | Promise<void>;
}

/**
 * Arms the legacy from the web app: the envelope is encrypted and stored first, then its identifier is registered
 * on-chain. A failed store call or a refused transaction fails the whole action, so nothing is ever registered with
 * a placeholder identifier.
 */
export async function armWebLegacy(input: ArmWebLegacyInput): Promise<ArmLegacyResult> {
  if (!/^[0-9a-fA-F]{64}$/.test(input.vaultSecretKeyHex)) throw new Error("legacyErrorNoSecretKey");
  return armLegacy({
    ownerAddress: input.ownerAddress,
    masterKey: input.masterKeyHex,
    vaultSecretKey: input.vaultSecretKeyHex,
    vaultCid: input.vaultCid,
    delayDays: input.delayDays,
    gracePeriodDays: input.gracePeriodDays,
    beneficiaries: input.beneficiaries,
    claimBaseUrl: input.appUrl,
    addressForClaimSecret: async (privateKeyHex) =>
      computeSmartAccountAddress(privateKeyToAccount(privateKeyHex as `0x${string}`)),
    upload: async (bundle, meta) => {
      const message = formatProofMessage(input.walletAddress, "legacy-envelope", Date.now());
      const signature = await input.signMessage(message);
      const res = await fetch("/api/legacy/envelope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: input.ownerAddress,
          walletAddress: input.walletAddress,
          signature,
          message,
          bundle,
          bundleHash: bundleCid(bundle),
          latestKeys: meta.latestKeys,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "legacyErrorEnvelopeUpload");
      }
      const data = (await res.json()) as { cid?: string };
      if (!data.cid) throw new Error("legacyErrorEnvelopeUpload");
      return data.cid;
    },
    onEnvelopeReady: input.onEnvelopeReady,
    register: async (envelopeCid, addresses) =>
      registerEnvelopeStrictly(input.smartAccount, envelopeCid, addresses, input.delayDays, input.gracePeriodDays, input.registration),
  });
}
