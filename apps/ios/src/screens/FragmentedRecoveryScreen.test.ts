import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

const ACTIVE = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";

describe("FragmentedRecoveryScreen — v2 only cutover", () => {
  const src = readFile("./FragmentedRecoveryScreen.tsx");

  it("reads the v2 contract address from its dedicated env var", () => {
    expect(src).toContain('const CONTRACT_ADDRESS = process.env.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS || "";');
    expect(src).toContain("contractAddress: CONTRACT_ADDRESS");
    expect(src).not.toContain("LEGACY_CONTRACT_ADDRESS");
    expect(src).not.toContain("legacyContractAddress");
  });

  it("passes the v2 contract config to getFragmentFromChain", () => {
    expect(src).toContain("getFragmentFromChain(lookupIdHash, contractConfig)");
  });

  it("pins the v2 Base mainnet deployment in EAS production/preview configs", () => {
    const eas = JSON.parse(readFile("../../eas.json")) as {
      build: Record<string, { env?: Record<string, string> }>;
    };
    for (const profile of ["preview", "production"]) {
      expect(eas.build[profile]?.env?.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS).toBe(ACTIVE);
      expect(eas.build[profile]?.env?.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_LEGACY).toBeUndefined();
    }
  });
});


describe("FragmentedRecoveryScreen — AA lookup compatibility", () => {
  const src = readFile("./FragmentedRecoveryScreen.tsx");

  it("resolves the manifest through the shared AA-first and legacy-fallback helper", () => {
    expect(src).toContain("resolveFragmentedRecoveryManifest");
    expect(src).not.toContain("const lookupIdHash = computeLookupIdHash(rid);");
    expect(src).not.toContain("computeLookupIdHash,");
  });

  it("offers an optional account address for a fresh device, without wallet wording", () => {
    expect(src).toContain("accountAddress");
    expect(src).toContain("fragmented.accountAddressLabel");
    expect(src).toContain("fragmented.accountAddressPlaceholder");
    expect(src).toContain("fragmented.accountAddressHint");
    expect(src).not.toContain("fragmented.connectWalletToStore");
  });
});
