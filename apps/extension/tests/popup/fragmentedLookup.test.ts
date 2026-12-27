import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import {
  resolveExtensionFragmentedRecoveryCandidates,
  resolveExtensionFragmentedManifest,
  type ExtensionFragmentedLookupDeps
} from "../../popup-src/src/lib/fragmentedLookup";

const RID = "0123456789abcdef0123456789abcdef";
const OWNER = "0x1111111111111111111111111111111111111111";
const AA = "0x2222222222222222222222222222222222222222";
const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");
const LEGACY_HASH = sha256(RID);
const AA_HASH = sha256(`${RID}:${AA}`);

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

describe("extension fragmented recovery lookup", () => {
  it("uses the stored AA address first and keeps the legacy fallback", async () => {
    const deps: ExtensionFragmentedLookupDeps = {
      getStoredAaAddress: vi.fn(async () => AA),
      computeAaFromOwner: vi.fn(async () => null)
    };
    await expect(resolveExtensionFragmentedRecoveryCandidates(RID, "", deps)).resolves.toEqual([AA_HASH, LEGACY_HASH]);
  });

  it("recovers a web-created AA manifest on a fresh extension from the optional account address", async () => {
    const deps: ExtensionFragmentedLookupDeps = {
      getStoredAaAddress: vi.fn(async () => null),
      computeAaFromOwner: vi.fn(async () => { throw new Error("offline"); })
    };
    const fetchManifest = vi.fn(async (hash: string) => {
      if (hash === AA_HASH) return { ok: true, status: 200, json: async () => manifestFixture(AA_HASH) };
      return { ok: false, status: 404, json: async () => ({ error: "Manifest introuvable" }) };
    });
    const result = await resolveExtensionFragmentedManifest(RID, AA, fetchManifest, deps);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lookupIdHash).toBe(AA_HASH);
      expect(result.candidates).toEqual([AA_HASH, LEGACY_HASH]);
    }
  });

  it("accepts an owner address and derives the AA key for the manifest lookup", async () => {
    const deps: ExtensionFragmentedLookupDeps = {
      getStoredAaAddress: vi.fn(async () => null),
      computeAaFromOwner: vi.fn(async (owner: string) => owner.toLowerCase() === OWNER ? AA : null)
    };
    await expect(resolveExtensionFragmentedRecoveryCandidates(RID, OWNER, deps)).resolves.toEqual([OWNER, AA_HASH, LEGACY_HASH].map((v) => v === OWNER ? sha256(`${RID}:${OWNER}`) : v));
  });

  it("falls back to the legacy manifest after a 404 on the AA key", async () => {
    const deps: ExtensionFragmentedLookupDeps = {
      getStoredAaAddress: vi.fn(async () => AA),
      computeAaFromOwner: vi.fn(async () => null)
    };
    const fetchManifest = vi.fn(async (hash: string) => {
      if (hash === LEGACY_HASH) return { ok: true, status: 200, json: async () => manifestFixture(LEGACY_HASH) };
      return { ok: false, status: 404, json: async () => ({}) };
    });
    const result = await resolveExtensionFragmentedManifest(RID, "", fetchManifest, deps);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lookupIdHash).toBe(LEGACY_HASH);
    expect(fetchManifest.mock.calls.map(([hash]) => hash)).toEqual([AA_HASH, LEGACY_HASH]);
  });

  it("wires the recovery form to the shared helper and optional account address", () => {
    const form = readFileSync(
      resolve(import.meta.dirname, "../../popup-src/src/components/FragmentedRecoveryForm.tsx"),
      "utf-8"
    );
    expect(form).toContain("resolveExtensionFragmentedManifest");
    expect(form).toContain("accountAddress");
    expect(form).toContain("fragmented.accountAddressLabel");
    expect(form).toContain("fragmented.accountAddressHint");
    expect(form).not.toContain("const lookupIdHash = computeLookupIdHash(rid);");
  });
});
