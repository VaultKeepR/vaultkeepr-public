import { describe, it, expect, vi } from "vitest";
import { createHash } from "node:crypto";
import {
  computeAaLookupIdHash,
  fragmentedLookupCandidates,
  fragmentedLookupCandidatesForAddresses,
  findFragmentedManifest,
  type FragmentedManifest
} from "./fragmented-vault";

const RID = "0123456789abcdef0123456789abcdef";
const AA = "0x1234567890abcdef1234567890abcdef12345678";
const AA_UPPER = "0x1234567890ABCDEF1234567890ABCDEF12345678";
const OTHER_AA = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";
const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");
const LEGACY_HASH = sha256(RID);
const AA_HASH = sha256(`${RID}:${AA}`);

function manifest(lookupIdHash: string): FragmentedManifest {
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

describe("fragmented cross-client lookup vectors", () => {
  it("keys the AA manifest with recoveryId:lowercaseAA exactly like web", () => {
    expect(computeAaLookupIdHash(RID, AA)).toBe(AA_HASH);
    expect(computeAaLookupIdHash(RID, AA_UPPER)).toBe(AA_HASH);
    expect(AA_HASH).not.toBe(LEGACY_HASH);
  });

  it("tries the AA-keyed hash first and keeps the legacy hash last", () => {
    expect(fragmentedLookupCandidates(RID, AA)).toEqual([AA_HASH, LEGACY_HASH]);
    expect(fragmentedLookupCandidates(RID, null)).toEqual([LEGACY_HASH]);
  });

  it("deduplicates AA candidates, ignores invalid values and always keeps legacy last", () => {
    expect(fragmentedLookupCandidatesForAddresses(RID, [AA_UPPER, null, "not-an-address", AA, OTHER_AA])).toEqual([
      AA_HASH,
      sha256(`${RID}:${OTHER_AA}`),
      LEGACY_HASH
    ]);
    expect(fragmentedLookupCandidatesForAddresses(RID, [])).toEqual([LEGACY_HASH]);
  });

  it("finds a web-created AA manifest first", async () => {
    const fetchManifest = vi.fn(async (hash: string) => {
      if (hash === AA_HASH) return { ok: true, status: 200, json: async () => manifest(AA_HASH) };
      return { ok: false, status: 404, json: async () => ({ error: "Manifest introuvable" }) };
    });
    const result = await findFragmentedManifest([AA_HASH, LEGACY_HASH], fetchManifest);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lookupIdHash).toBe(AA_HASH);
      expect(result.manifest.lookupIdHash).toBe(AA_HASH);
    }
    expect(fetchManifest).toHaveBeenCalledTimes(1);
  });

  it("falls back to the legacy manifest after a 404 on the AA hash", async () => {
    const fetchManifest = vi.fn(async (hash: string) => {
      if (hash === LEGACY_HASH) return { ok: true, status: 200, json: async () => manifest(LEGACY_HASH) };
      return { ok: false, status: 404, json: async () => ({}) };
    });
    const result = await findFragmentedManifest([AA_HASH, LEGACY_HASH], fetchManifest);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lookupIdHash).toBe(LEGACY_HASH);
    expect(fetchManifest.mock.calls.map(([hash]) => hash)).toEqual([AA_HASH, LEGACY_HASH]);
  });

  it("returns not-found after every candidate is 404", async () => {
    const result = await findFragmentedManifest([AA_HASH, LEGACY_HASH], async () => ({
      ok: false,
      status: 404,
      json: async () => ({})
    }));
    expect(result).toEqual({ ok: false, reason: "not-found", candidates: [AA_HASH, LEGACY_HASH] });
  });

  it("surfaces a non-404 manifest failure without trying legacy", async () => {
    const fetchManifest = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: "store unavailable" })
    }));
    const result = await findFragmentedManifest([AA_HASH, LEGACY_HASH], fetchManifest);
    expect(result).toMatchObject({
      ok: false,
      reason: "http-error",
      status: 500,
      error: "store unavailable",
      lookupIdHash: AA_HASH
    });
    expect(fetchManifest).toHaveBeenCalledTimes(1);
  });
});
