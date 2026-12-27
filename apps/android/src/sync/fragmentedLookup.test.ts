import { describe, it, expect, vi } from "vitest";
import { createHash } from "node:crypto";

vi.mock("@vaultkeepr/smart-account", () => ({
  getIdentitySnapshot: () => ({ owner: null, smartAccount: null }),
  computeSmartAccountAddress: async () => "0x9999999999999999999999999999999999999999"
}));
vi.mock("../storage/secretKeyStorage", () => ({ getStoredSecretKey: async () => null }));
vi.mock("../storage/syncStorage", () => ({ getStoredWalletAddress: async () => null }));

import {
  resolveFragmentedRecoveryCandidates,
  resolveFragmentedRecoveryManifest,
  type FragmentedRecoveryLookupDeps
} from "./fragmentedLookup";

const RID = "0123456789abcdef0123456789abcdef";
const OWNER = "0x1111111111111111111111111111111111111111";
const AA = "0x2222222222222222222222222222222222222222";
const OTHER_AA = "0x3333333333333333333333333333333333333333";
const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");
const LEGACY_HASH = sha256(RID);
const AA_HASH = sha256(`${RID}:${AA}`);
const OTHER_AA_HASH = sha256(`${RID}:${OTHER_AA}`);
const EXPLICIT_HASH = sha256(`${RID}:${OWNER}`);

function manifestFixture(lookupIdHash: string) {
  return {
    version: 5,
    lookupIdHash,
    vaultCid: "synthetic-vault-cid",
    threshold: 3,
    total: 5,
    partCids: {},
    updatedAt: 1
  };
}

function makeDeps(overrides: Partial<{
  localAa: string | null;
  localOwner: string | null;
  secretKey: string | null;
  ownerFromKey: string | null;
  storedWallet: string | null;
  computedAa: string | null;
}> = {}) {
  const computeAaAddress = vi.fn(async (owner: string) => {
    if (overrides.computedAa === null) return null;
    if (owner.toLowerCase() === OWNER && overrides.computedAa === undefined) return AA;
    if (owner.toLowerCase() === OTHER_AA && overrides.computedAa === undefined) return null;
    return overrides.computedAa ?? null;
  });
  const deps: FragmentedRecoveryLookupDeps = {
    getLocalSmartAccountAddress: () => overrides.localAa ?? null,
    getLocalOwnerAddress: () => overrides.localOwner ?? null,
    getStoredSecretKey: async () => overrides.secretKey ?? null,
    ownerAddressFromSecretKey: async () => overrides.ownerFromKey ?? OWNER,
    getStoredWalletAddress: async () => overrides.storedWallet ?? null,
    computeAaAddress
  };
  return { deps, computeAaAddress };
}

describe("fragmented recovery lookup (Android)", () => {
  it("uses the local AA address first and keeps the legacy fallback", async () => {
    const { deps } = makeDeps({ localAa: AA });
    await expect(resolveFragmentedRecoveryCandidates(RID, "", deps)).resolves.toEqual([AA_HASH, LEGACY_HASH]);
  });

  it("recovers a web-created AA manifest on a fresh device from the optional account address", async () => {
    const { deps } = makeDeps({});
    await expect(resolveFragmentedRecoveryCandidates(RID, AA, deps)).resolves.toEqual([AA_HASH, LEGACY_HASH]);
    const fetchManifest = vi.fn(async (hash: string) => {
      if (hash === AA_HASH) return { ok: true, status: 200, json: async () => manifestFixture(AA_HASH) };
      return { ok: false, status: 404, json: async () => ({ error: "Manifest introuvable" }) };
    });
    const result = await resolveFragmentedRecoveryManifest(RID, AA, fetchManifest, deps);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lookupIdHash).toBe(AA_HASH);
      expect(result.manifest.lookupIdHash).toBe(AA_HASH);
      expect(result.candidates).toEqual([AA_HASH, LEGACY_HASH]);
    }
  });

  it("derives the AA from the stored secret key when no local smart account is cached", async () => {
    const { deps } = makeDeps({ secretKey: "secret-key", ownerFromKey: OWNER });
    await expect(resolveFragmentedRecoveryCandidates(RID, "", deps)).resolves.toEqual([AA_HASH, LEGACY_HASH]);
  });

  it("derives the AA from the stored account address and falls back to legacy after 404", async () => {
    const { deps } = makeDeps({ storedWallet: OWNER });
    const fetchManifest = vi.fn(async (hash: string) => {
      if (hash === LEGACY_HASH) return { ok: true, status: 200, json: async () => manifestFixture(LEGACY_HASH) };
      return { ok: false, status: 404, json: async () => ({}) };
    });
    const result = await resolveFragmentedRecoveryManifest(RID, "", fetchManifest, deps);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lookupIdHash).toBe(LEGACY_HASH);
    expect(fetchManifest.mock.calls.map(([hash]) => hash)).toEqual([AA_HASH, LEGACY_HASH]);
  });

  it("tries both direct AA and owner-derived AA for the optional account address", async () => {
    const { deps } = makeDeps({ localAa: OTHER_AA, localOwner: null });
    const candidates = await resolveFragmentedRecoveryCandidates(RID, OWNER, deps);
    expect(candidates).toEqual([OTHER_AA_HASH, EXPLICIT_HASH, AA_HASH, LEGACY_HASH]);
  });

  it("uses only the legacy hash on a fresh device without an account address", async () => {
    const { deps } = makeDeps({});
    await expect(resolveFragmentedRecoveryCandidates(RID, "", deps)).resolves.toEqual([LEGACY_HASH]);
  });
});
