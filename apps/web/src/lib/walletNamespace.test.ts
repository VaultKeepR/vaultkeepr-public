import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHmac } from "node:crypto";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { autosaveDelegationVerifyMessages } from "./walletDelegationMessages";

// Deterministic stand-in for the counterfactual address: these tests never call the RPC.
vi.mock("@vaultkeepr/smart-account/kernel", async () => {
  const { createHmac } = await import("node:crypto");
  return {
    computeSmartAccountAddress: async (owner: { address: string }) =>
      "0x" + createHmac("sha256", "test-sa-mapping").update(owner.address.toLowerCase()).digest("hex").slice(0, 40),
  };
});

import { isOwnedSmartAccount } from "./walletNamespace";
import { lookupKeyFor } from "../app/api/vault-cid/store";

const saOf = (eoa: string) =>
  "0x" + createHmac("sha256", "test-sa-mapping").update(eoa.toLowerCase()).digest("hex").slice(0, 40);
const SECRET = "s".repeat(40);
const LEGACY_CONSTANT = "dev-only-vaultkeepr-cid-key-0000000000000000";

describe("pointer namespaces", () => {
  beforeEach(() => { process.env.VAULT_CID_LOOKUP_KEY = SECRET; });
  afterEach(() => { delete process.env.VAULT_CID_LOOKUP_KEY; });

  it("keeps the legacy key byte-for-byte, so existing entries stay readable", () => {
    const addr = "0x1111111111111111111111111111111111111111";
    const expected = createHmac("sha256", LEGACY_CONSTANT).update(addr).digest("hex");
    expect(lookupKeyFor(addr)).toBe(expected);
    expect(lookupKeyFor(addr, "legacy")).toBe(expected);
  });

  it("derives a different key for Smart Accounts from the server secret", () => {
    const addr = "0x2222222222222222222222222222222222222222";
    expect(lookupKeyFor(addr, "sa")).not.toBe(lookupKeyFor(addr, "legacy"));
    expect(lookupKeyFor(addr, "sa")).toBe(createHmac("sha256", SECRET).update(addr).digest("hex"));
  });

  it("fails closed when the secret is absent", () => {
    delete process.env.VAULT_CID_LOOKUP_KEY;
    expect(() => lookupKeyFor("0x2222222222222222222222222222222222222222", "sa")).toThrow("missing");
  });
});

describe("Smart Account proof", () => {
  beforeEach(() => { process.env.VAULT_CID_LOOKUP_KEY = SECRET; });
  afterEach(() => { delete process.env.VAULT_CID_LOOKUP_KEY; });

  const session = "session-under-test";
  const future = () => Math.floor(Date.now() / 1000) + 600;

  it("accepts a delegation signed by the owner EOA, for that owner's Smart Account", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const exp = future();
    const [current, legacy] = autosaveDelegationVerifyMessages(session, exp);
    for (const message of [current, legacy]) {
      const delegationSignature = await owner.signMessage({ message });
      expect(await isOwnedSmartAccount({
        wallet: saOf(owner.address), delegationSignature, sessionId: session, expiryTimestamp: exp,
      })).toBe(true);
    }
  });

  it("refuses a plain EOA, a foreign Smart Account, and a signature from another key", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const other = privateKeyToAccount(generatePrivateKey());
    const exp = future();
    const [message] = autosaveDelegationVerifyMessages(session, exp);
    const ownerSig = await owner.signMessage({ message });
    const otherSig = await other.signMessage({ message });
    const base = { sessionId: session, expiryTimestamp: exp };
    expect(await isOwnedSmartAccount({ ...base, wallet: owner.address, delegationSignature: ownerSig })).toBe(false);
    expect(await isOwnedSmartAccount({ ...base, wallet: saOf(other.address), delegationSignature: ownerSig })).toBe(false);
    expect(await isOwnedSmartAccount({ ...base, wallet: saOf(owner.address), delegationSignature: otherSig })).toBe(false);
  });

  it("refuses expired, passkey-ecdsa, malformed proofs, and everything when the secret is absent", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const exp = future();
    const [message] = autosaveDelegationVerifyMessages(session, exp);
    const sig = await owner.signMessage({ message });
    const wallet = saOf(owner.address);
    const past = Math.floor(Date.now() / 1000) - 5;
    expect(await isOwnedSmartAccount({ wallet, delegationSignature: sig, sessionId: session, expiryTimestamp: past })).toBe(false);
    expect(await isOwnedSmartAccount({ wallet, delegationSignature: sig, sessionId: session, expiryTimestamp: exp, authType: "passkey-ecdsa" })).toBe(false);
    expect(await isOwnedSmartAccount({ wallet, delegationSignature: "0xdeadbeef", sessionId: session, expiryTimestamp: exp })).toBe(false);
    delete process.env.VAULT_CID_LOOKUP_KEY;
    expect(await isOwnedSmartAccount({ wallet, delegationSignature: sig, sessionId: session, expiryTimestamp: exp })).toBe(false);
  });
});
