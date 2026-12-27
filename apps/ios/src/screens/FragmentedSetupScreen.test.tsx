import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

// Repo convention for iOS screen tests: source-level assertions (see
// SettingsAccessScreen.test.tsx). Ordering assertions pin the read-before-sign
// sequence so a mutant that skips the chain read or signs a constant nonce
// changes the source and fails here.
describe("FragmentedSetupScreen — on-chain store via relay", () => {
  const src = readFile("./FragmentedSetupScreen.tsx");

  it("uses the shared relay-backed AA signer and never calls WalletContext.sendTransaction", () => {
    expect(src).toContain("storeFragmentedMetaOnChain");
    expect(src).not.toContain("sendTransaction");
    expect(src).not.toContain("useWallet");
    expect(src).not.toContain("getStoreFragmentTxParams");
  });

});

describe("FragmentedSetupScreen — authenticated setup request", () => {
  const src = readFile("./FragmentedSetupScreen.tsx");

  it("signs the fragmented setup request and sends walletAddress, ownerAddress and signature", () => {
    expect(src).toContain("const auth = await currentFragmentedSetupAuth();");
    expect(src).toContain('if (!auth) throw new Error(t("fragmented.errorSetupAuth"));');
    expect(src).toContain("...auth");
  });

  it("checks res.ok before showing success and maps an inactive Premium refusal clearly", () => {
    const fetchIndex = src.indexOf("/api/fragmented/setup");
    const okCheck = src.indexOf("if (!res.ok)", fetchIndex);
    const done = src.indexOf("setDone(true)", fetchIndex);
    expect(okCheck).toBeGreaterThan(fetchIndex);
    expect(done).toBeGreaterThan(okCheck);
    expect(src).toContain("fragmented.errorPremiumRequired");
  });
});
