import type { Address } from "viem";
import {
  ENVELOPE_CID_PREFIX,
  MAX_ENVELOPE_BYTES,
  envelopeCidFor,
  isEnvelopeCid,
  parseEnvelopeBundleJson,
} from "@vaultkeepr/legacy";

// The legacy envelope is a public ciphertext: only the heir's key opens it. It is addressed by the hash of its own
// bytes, so anyone holding the bundle can check that the pointer registered on-chain names exactly that content.
// The identifier and the bundle parser live in @vaultkeepr/legacy, so the web client and this route cannot drift.
export { ENVELOPE_CID_PREFIX, MAX_ENVELOPE_BYTES, envelopeCidFor, isEnvelopeCid };

export interface ParsedEnvelope {
  bundleJson: string;
  owner: Address;
  beneficiaryAddresses: Address[];
}

/** Rejects anything that is not a complete, well-formed envelope bundle for this owner. */
export function parseEnvelopeBundle(raw: string, expectedOwner: string): ParsedEnvelope | { error: string } {
  let bundle: ReturnType<typeof parseEnvelopeBundleJson>;
  try {
    bundle = parseEnvelopeBundleJson(raw);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (bundle.owner.toLowerCase() !== expectedOwner.toLowerCase()) return { error: "owner du bundle different" };

  return {
    bundleJson: raw,
    owner: bundle.owner.toLowerCase() as Address,
    beneficiaryAddresses: Object.keys(bundle.envelopes) as Address[],
  };
}
