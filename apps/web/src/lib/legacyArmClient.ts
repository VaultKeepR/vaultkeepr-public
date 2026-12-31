import {
  armLegacyFromClient,
  envelopeCidFor,
  type ArmBeneficiaryInput,
  type ArmLegacyResult,
  type LegacyRegistrationOptions,
  type SmartAccountLike,
} from "@vaultkeepr/legacy";
import { computeSmartAccountAddress } from "@vaultkeepr/smart-account";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";

export function bundleCid(bundle: string): string {
  return envelopeCidFor(bundle);
}

export interface ArmWebLegacyInput {
  ownerAddress: Address;
  walletAddress: Address;
  masterKeyHex: string;
  vaultSecretKeyHex: string;
  vaultCid: string;
  delayDays: number;
  gracePeriodDays: number;
  beneficiaries: ArmBeneficiaryInput[];
  signMessage: (message: string) => Promise<string>;
  smartAccount: SmartAccountLike;
  appUrl: string;
  registration?: LegacyRegistrationOptions;
  onEnvelopeReady?: (published: { envelopeCid: string; claims: ArmLegacyResult["claims"] }) => void | Promise<void>;
}

export async function armWebLegacy(input: ArmWebLegacyInput): Promise<ArmLegacyResult> {
  if (!/^[0-9a-fA-F]{64}$/.test(input.vaultSecretKeyHex)) throw new Error("legacyErrorNoSecretKey");
  return armLegacyFromClient({
    ownerAddress: input.ownerAddress,
    walletAddress: input.walletAddress,
    masterKey: input.masterKeyHex,
    vaultSecretKey: input.vaultSecretKeyHex,
    vaultCid: input.vaultCid,
    delayDays: input.delayDays,
    gracePeriodDays: input.gracePeriodDays,
    beneficiaries: input.beneficiaries,
    apiBaseUrl: "",
    claimBaseUrl: input.appUrl,
    signMessage: input.signMessage,
    smartAccount: input.smartAccount,
    addressForClaimSecret: async (privateKeyHex) =>
      computeSmartAccountAddress(privateKeyToAccount(privateKeyHex as `0x${string}`)),
    registration: input.registration,
    onEnvelopeReady: input.onEnvelopeReady,
  });
}
