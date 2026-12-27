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

  it("uses the v2 contract through the shared relay-backed AA signer, never sendTransaction", () => {
    expect(setup).toContain('const CONTRACT_ADDRESS = process.env.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS || "";');
    expect(setup).toContain("const contractConfig: FragmentContractConfig = { contractAddress: CONTRACT_ADDRESS };");
    expect(setup).toContain("storeFragmentedMetaOnChain");
    expect(setup).not.toContain("getStoreFragmentTxParams");
    expect(setup).not.toContain("sendTransaction");
    expect(setup).not.toContain("useWallet");
    expect(setup).not.toContain("LEGACY_CONTRACT_ADDRESS");
    expect(setup).not.toContain("legacyContractAddress");
  });


  it("does not require an address before storing the part on-chain", () => {
    expect(setup).not.toContain("!address");
    expect(setup).toContain('t("fragmented.storeOnChain")');
    expect(setup).not.toContain("fragmented.connectWalletToStore");
  });

  it("resolves recovery through the shared AA-first and legacy-fallback helper", () => {
    expect(recovery).toContain("resolveFragmentedRecoveryManifest");
    expect(recovery).not.toContain("const lookupIdHash = computeLookupIdHash(rid);");
    expect(recovery).not.toContain("computeLookupIdHash,");
    expect(recovery).toContain("accountAddress");
    expect(recovery).toContain("fragmented.accountAddressLabel");
    expect(recovery).toContain("fragmented.accountAddressHint");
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

  it("authenticates /api/fragmented/setup with walletAddress, ownerAddress and signature", () => {
    expect(setup).toContain("const auth = await currentFragmentedSetupAuth();");
    expect(setup).toContain('if (!auth) throw new Error(t("fragmented.errorSetupAuth"));');
    expect(setup).toContain("...auth");
  });

  it("checks res.ok before success and maps a Premium refusal clearly", () => {
    const fetchIndex = setup.indexOf("/api/fragmented/setup");
    const okCheck = setup.indexOf("if (!res.ok)", fetchIndex);
    const done = setup.indexOf("setDone(true)", fetchIndex);
    expect(okCheck).toBeGreaterThan(fetchIndex);
    expect(done).toBeGreaterThan(okCheck);
    expect(setup).toContain("fragmented.errorPremiumRequired");
  });
});
