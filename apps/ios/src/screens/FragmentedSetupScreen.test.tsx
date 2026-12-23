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
describe("FragmentedSetupScreen — on-chain store nonce handling", () => {
  const src = readFile("./FragmentedSetupScreen.tsx");

  it("reads the current fragment nonce from the chain before signing", () => {
    const read = src.indexOf("getFragmentNonceFromChain(lookupIdHash, contractConfig)");
    const sign = src.indexOf("signStoreFragmentMeta(password, lookupIdHash, encryptedPrefix, nonce");
    expect(read).toBeGreaterThan(-1);
    expect(sign).toBeGreaterThan(read);
  });

  it("fails closed when the nonce read comes back empty", () => {
    const guard = src.indexOf('if (nonce === null) throw new Error("fragment nonce unavailable")');
    const sign = src.indexOf("signStoreFragmentMeta(password, lookupIdHash, encryptedPrefix, nonce");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(sign);
  });

  it("passes the read nonce and the full EIP-712 domain to the signer", () => {
    expect(src).toContain("getFragmentDomain({ chainId: 8453, verifyingContract: CONTRACT_ADDRESS })");
    expect(src).toContain("signStoreFragmentMeta(password, lookupIdHash, encryptedPrefix, nonce, domain, sk || undefined)");
  });

  it("sends the exact read nonce to the relay", () => {
    expect(src).toContain("nonce: nonce.toString()");
  });
});
