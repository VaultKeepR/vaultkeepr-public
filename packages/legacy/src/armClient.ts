import type { Address } from "viem";
import { armLegacy, registerEnvelopeStrictly, type ArmBeneficiaryInput, type ArmLegacyClaim, type ArmLegacyResult, type LegacyRegistrationOptions, type SmartAccountLike } from "./arm";
import { envelopeCidFor } from "./envelope";

export const LEGACY_ENVELOPE_PROOF_ACTION = "legacy-envelope";

export function formatLegacyEnvelopeProof(address: string, timestampMs: number): string {
  return `VaultKeepR:${address}:${LEGACY_ENVELOPE_PROOF_ACTION}:${timestampMs}`;
}

export interface ArmLegacyClientInput {
  ownerAddress: Address;
  walletAddress: Address;
  masterKey: string;
  vaultSecretKey: string;
  vaultCid: string;
  delayDays: number;
  gracePeriodDays: number;
  beneficiaries: ArmBeneficiaryInput[];
  apiBaseUrl?: string;
  claimBaseUrl: string;
  signMessage: (message: string) => Promise<string>;
  smartAccount: SmartAccountLike;
  addressForClaimSecret: (privateKeyHex: string) => Promise<Address>;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  registration?: LegacyRegistrationOptions;
  onEnvelopeReady?: (published: { envelopeCid: string; claims: ArmLegacyClaim[] }) => void | Promise<void>;
}

interface EnvelopeUploadResponse {
  cid?: unknown;
  error?: unknown;
}

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47 /* "/" */) end -= 1;
  return value.slice(0, end);
}

function legacyEnvelopeEndpoint(apiBaseUrl: string | undefined): string {
  const base = stripTrailingSlashes((apiBaseUrl || "").trim());
  return `${base}/api/legacy/envelope`;
}

export async function armLegacyFromClient(input: ArmLegacyClientInput): Promise<ArmLegacyResult> {
  if (!/^[0-9a-fA-F]{64}$/.test(input.vaultSecretKey)) {
    throw new Error("legacyErrorNoSecretKey");
  }
  const claimBaseUrl = stripTrailingSlashes(input.claimBaseUrl.trim());
  if (!claimBaseUrl) throw new Error("legacyErrorActivation");

  const endpoint = legacyEnvelopeEndpoint(input.apiBaseUrl);
  const now = input.nowMs ?? (() => Date.now());

  return armLegacy({
    ownerAddress: input.ownerAddress,
    masterKey: input.masterKey,
    vaultSecretKey: input.vaultSecretKey,
    vaultCid: input.vaultCid,
    delayDays: input.delayDays,
    gracePeriodDays: input.gracePeriodDays,
    beneficiaries: input.beneficiaries,
    claimBaseUrl,
    addressForClaimSecret: input.addressForClaimSecret,
    upload: async (bundle, meta) => {
      const message = formatLegacyEnvelopeProof(input.walletAddress, now());
      const signature = await input.signMessage(message);
      const doFetch = input.fetchImpl ?? fetch;
      const res = await doFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: input.ownerAddress,
          walletAddress: input.walletAddress,
          signature,
          message,
          bundle,
          bundleHash: envelopeCidFor(bundle),
          latestKeys: meta.latestKeys,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as EnvelopeUploadResponse;
        throw new Error(typeof data.error === "string" && data.error ? data.error : "legacyErrorEnvelopeUpload");
      }
      const data = (await res.json()) as EnvelopeUploadResponse;
      if (typeof data.cid !== "string" || !data.cid) throw new Error("legacyErrorEnvelopeUpload");
      return data.cid;
    },
    onEnvelopeReady: input.onEnvelopeReady,
    register: async (envelopeCid, addresses) =>
      registerEnvelopeStrictly(
        input.smartAccount,
        envelopeCid,
        addresses,
        input.delayDays,
        input.gracePeriodDays,
        input.registration
      ),
  });
}
