import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

const ACTIVE = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";

describe("Android fragment screens — v2 only cutover", () => {
  const setup = readFile("./FragmentedSetupScreen.tsx");
  const recovery = readFile("./FragmentedRecoveryScreen.tsx");

  it("uses the v2 contract for direct writes with no legacy read address", () => {
    expect(setup).toContain('const CONTRACT_ADDRESS = process.env.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS || "";');
    expect(setup).toContain("const contractConfig: FragmentContractConfig = { contractAddress: CONTRACT_ADDRESS };");
    expect(setup).toContain("getStoreFragmentTxParams(lookupIdHash, smartcontractPayload, contractConfig)");
    expect(setup).not.toContain("LEGACY_CONTRACT_ADDRESS");
    expect(setup).not.toContain("legacyContractAddress");
  });

  it("reads recovery from the v2 contract only", () => {
    expect(recovery).toContain('const CONTRACT_ADDRESS = process.env.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS || "";');
    expect(recovery).toContain("contractAddress: CONTRACT_ADDRESS");
    expect(recovery).toContain("getFragmentFromChain(lookupIdHash, contractConfig)");
    expect(recovery).not.toContain("LEGACY_CONTRACT_ADDRESS");
    expect(recovery).not.toContain("legacyContractAddress");
  });

  it("pins the v2 Base mainnet deployment in EAS preview/production configs", () => {
    const eas = JSON.parse(readFile("../../eas.json")) as {
      build: Record<string, { env?: Record<string, string> }>;
    };
    for (const profile of ["preview", "production"]) {
      expect(eas.build[profile]?.env?.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS).toBe(ACTIVE);
      expect(eas.build[profile]?.env?.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_LEGACY).toBeUndefined();
    }
  });
});
