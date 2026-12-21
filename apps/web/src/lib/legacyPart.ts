import {
  bytesToHex,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  hexToBytes,
  openVaultPayloadMasterKey,
  parseVault,
  PAYLOAD_VERSION_V5,
  type Vault,
  type VaultPayload,
} from "@vaultkeepr/core";
import {
  decryptFromBundle,
  deriveClaimPrivateKey,
  deriveLegacyLatestKey,
  parseEnvelopeBundleJson,
  type LegacyPayload,
} from "@vaultkeepr/legacy";
import type { Address } from "viem";
import { readPublishedPayload } from "./vault-web/syncPayload";

/**
 * Reads the stored envelope and opens the heir's part. The route returns the bundle as a JSON string: it is parsed
 * and validated here before decryption, so the string can never reach decryptFromBundle, which reads a bundle object.
 */
export async function fetchLegacyPart(input: {
  envelopeCid: string;
  secret: string;
  heirAddress: Address;
  fetchImpl?: typeof fetch;
}): Promise<LegacyPayload> {
  const doFetch = input.fetchImpl ?? fetch;
  // One-way lookup key derived from the claim secret (the secret itself stays in the URL fragment and is never
  // sent): the route uses it to check that the on-chain claim belongs to this heir before releasing the bundle.
  const lookupKey = deriveLegacyLatestKey(input.secret);
  const res = await doFetch(`/api/legacy/envelope?cid=${encodeURIComponent(input.envelopeCid)}`, {
    headers: { "x-legacy-key": lookupKey },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
    if (data.error === "legacyErrorEnvelopeRearm" || data.code === "legacyErrorEnvelopeRearm") {
      throw new Error("legacyErrorEnvelopeRearm");
    }
    throw new Error(String(res.status));
  }
  const body = (await res.json()) as { bundle?: unknown };
  if (typeof body.bundle !== "string") throw new Error("legacyErrorEnvelopeBundle");
  const bundle = parseEnvelopeBundleJson(body.bundle);
  // The key is derived from the secret alone: no account, no signature, nothing stored on a server.
  return decryptFromBundle(deriveClaimPrivateKey(input.secret), input.heirAddress, bundle);
}

export interface ResolvedLegacyVaultCid {
  cid: string;
  source: "latest" | "snapshot";
  /** True when the latest pointer could not be checked and the arm-time snapshot is used instead. */
  stale: boolean;
}

/**
 * Resolves the newest vault CID for this heir. The lookup key is derived locally from the claim secret (never
 * sent: only its one-way hash is), so a caller without the link cannot ask for it. A 404 means the owner never
 * synced after arming and the envelope snapshot is the right answer; a failed lookup or a malformed answer falls
 * back to the snapshot with `stale: true` so the page can warn that later entries may be missing.
 */
export async function resolveLatestVaultCid(input: {
  secret: string;
  snapshotCid: string;
  fetchImpl?: typeof fetch;
}): Promise<ResolvedLegacyVaultCid> {
  const doFetch = input.fetchImpl ?? fetch;
  let key: string;
  try {
    key = deriveLegacyLatestKey(input.secret);
  } catch {
    return { cid: input.snapshotCid, source: "snapshot", stale: false };
  }
  try {
    const res = await doFetch("/api/legacy/latest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    if (res.status === 404) return { cid: input.snapshotCid, source: "snapshot", stale: false };
    if (!res.ok) return { cid: input.snapshotCid, source: "snapshot", stale: true };
    const data = (await res.json()) as { cid?: unknown };
    if (typeof data.cid !== "string" || !/^[A-Za-z0-9]{8,128}$/.test(data.cid)) {
      return { cid: input.snapshotCid, source: "snapshot", stale: true };
    }
    return { cid: data.cid, source: "latest", stale: false };
  } catch {
    return { cid: input.snapshotCid, source: "snapshot", stale: true };
  }
}

/**
 * Opens the vault payload fetched for the heir. New envelopes carry the vault's stable secret key: the payload is
 * encrypted with Argon2(secretKey, salt), like every client's sync writer (web, extension, iOS, Android). Older
 * envelopes without that field keep their direct master-key decryption.
 */
export async function openLegacyVaultPayload(part: LegacyPayload, rawPayload: string): Promise<Vault> {
  const stored = JSON.parse(rawPayload) as Record<string, unknown>;
  if (part.vaultSecretKey) {
    const payload = readPublishedPayload(stored);
    if (!payload.salt) throw new Error("sync-payload-invalid");
    const material = deriveKeyFromPasswordArgon2(part.vaultSecretKey, hexToBytes(payload.salt));
    const key =
      payload.version >= PAYLOAD_VERSION_V5 && payload.envelope
        ? openVaultPayloadMasterKey(
            { ...(stored as unknown as VaultPayload), version: payload.version },
            { secp256k1PrivateKeyHex: bytesToHex(material), hybridMasterMaterial: material }
          )
        : material;
    const vaultJson = decryptVault(
      {
        ciphertext: payload.ciphertext,
        nonce: payload.nonce,
        commitment: payload.commitment,
        version: payload.version,
      },
      key,
      { wipeKeyAfterUse: false }
    );
    if (typeof vaultJson !== "string") throw new Error("sync-payload-invalid");
    return parseVault(vaultJson);
  }

  const legacy = stored as {
    ciphertext: string;
    nonce: string;
    commitment?: string;
    version: number;
  };
  const vaultJson = decryptVault(
    {
      ciphertext: legacy.ciphertext,
      nonce: legacy.nonce,
      commitment: legacy.commitment,
      version: legacy.version,
    },
    hexToBytes(part.masterKey.replace(/^0x/, "")),
    { wipeKeyAfterUse: false }
  );
  if (typeof vaultJson !== "string") throw new Error("sync-payload-invalid");
  return parseVault(vaultJson);
}
