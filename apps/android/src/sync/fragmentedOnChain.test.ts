import { describe, it, expect, vi } from "vitest";

import {
  FragmentedStoreError,
  storeFragmentedMetaOnChain,
  type FragmentedOnChainDeps
} from "./fragmentedOnChain";

const HASH = "a".repeat(64);
const CONTRACT = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";
const API_BASE = "https://vaultkeepr.example";
const OWNER = "0x1111111111111111111111111111111111111111";
const PAYLOAD = JSON.stringify({ version: 5, fragmentIndex: 3, ciphertext: "cipher", nonce: "nonce" });
const EXPECTED_HEX = `0x${Buffer.from(PAYLOAD, "utf8").toString("hex")}`;

function makeHarness(overrides: Partial<{
  nonce: bigint | null;
  ownerOk: boolean;
  signer: unknown | null;
  relay: { ok: boolean; status: number; body: unknown };
}> = {}) {
  const order: string[] = [];
  const signer = { address: OWNER as `0x${string}`, signTypedData: vi.fn() };
  const getSigner = vi.fn(async () => {
    order.push("signer");
    return overrides.signer === undefined ? signer : overrides.signer;
  });
  const getNonce = vi.fn(async () => {
    order.push("nonce");
    return overrides.nonce === undefined ? 7n : overrides.nonce;
  });
  const signMeta = vi.fn(async (...args: unknown[]) => {
    order.push("sign");
    const signerArg = args[0] as { address: string };
    return { signature: "0xsig", owner: signerArg.address };
  });
  const waitForOwnership = vi.fn(async () => {
    order.push("wait");
    return overrides.ownerOk === undefined ? true : overrides.ownerOk;
  });
  const relay = overrides.relay ?? { ok: true, status: 200, body: { txHash: "0xtx" } };
  const fetchFn = vi.fn(async (_input: unknown, _init?: unknown) => {
    order.push("relay");
    return { ok: relay.ok, status: relay.status, json: async () => relay.body } as unknown as Response;
  });
  const deps = {
    getSigner,
    getNonce,
    signMeta,
    waitForOwnership,
    fetch: fetchFn
  } as unknown as FragmentedOnChainDeps;
  return { order, signer, getSigner, getNonce, signMeta, waitForOwnership, fetchFn, deps };
}

describe("fragmented on-chain store via relay (Android)", () => {
  it("reads the nonce, signs EIP-712, posts to /api/fragmented/relay and verifies ownership", async () => {
    const h = makeHarness();
    const result = await storeFragmentedMetaOnChain({
      lookupIdHash: HASH,
      smartcontractPayload: PAYLOAD,
      contractAddress: CONTRACT,
      apiBase: API_BASE
    }, h.deps);

    expect(result).toEqual({ txHash: "0xtx", owner: OWNER });
    expect(h.getNonce).toHaveBeenCalledWith(HASH, { contractAddress: CONTRACT });
    expect(h.order.indexOf("nonce")).toBeLessThan(h.order.indexOf("sign"));
    expect(h.order.indexOf("sign")).toBeLessThan(h.order.indexOf("relay"));
    expect(h.order.indexOf("relay")).toBeLessThan(h.order.indexOf("wait"));
    expect(h.signMeta.mock.calls[0]?.[0]).toBe(h.signer);
    expect(h.signMeta.mock.calls[0]?.[1]).toBe(HASH);
    expect(h.signMeta.mock.calls[0]?.[2]).toBe(EXPECTED_HEX);
    expect(h.signMeta.mock.calls[0]?.[3]).toBe(7n);
    expect(h.signMeta.mock.calls[0]?.[4]).toMatchObject({ chainId: 8453, verifyingContract: CONTRACT });

    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    expect(h.fetchFn.mock.calls[0]?.[0]).toBe(`${API_BASE}/api/fragmented/relay`);
    const init = h.fetchFn.mock.calls[0]?.[1] as unknown as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      lookupIdHash: HASH,
      encryptedPayload: EXPECTED_HEX,
      owner: OWNER,
      nonce: "7",
      signature: "0xsig",
      chainId: 8453
    });
    expect(h.waitForOwnership).toHaveBeenCalledWith(HASH, OWNER, { contractAddress: CONTRACT });
  });

  it("fails closed when the chain nonce cannot be read", async () => {
    const h = makeHarness({ nonce: null });
    await expect(storeFragmentedMetaOnChain({
      lookupIdHash: HASH, smartcontractPayload: PAYLOAD, contractAddress: CONTRACT, apiBase: API_BASE
    }, h.deps)).rejects.toMatchObject({ name: "FragmentedStoreError", code: "nonce-unavailable" });
    expect(h.signMeta).not.toHaveBeenCalled();
    expect(h.fetchFn).not.toHaveBeenCalled();
  });

  it("maps a Premium 403 to a typed error and never verifies ownership", async () => {
    const h = makeHarness({ relay: { ok: false, status: 403, body: { error: "Premium requis pour le Shamir." } } });
    await expect(storeFragmentedMetaOnChain({
      lookupIdHash: HASH, smartcontractPayload: PAYLOAD, contractAddress: CONTRACT, apiBase: API_BASE
    }, h.deps)).rejects.toMatchObject({ name: "FragmentedStoreError", code: "premium-required" });
    expect(h.waitForOwnership).not.toHaveBeenCalled();
  });

  it("fails when on-chain ownership verification returns false", async () => {
    const h = makeHarness({ ownerOk: false });
    await expect(storeFragmentedMetaOnChain({
      lookupIdHash: HASH, smartcontractPayload: PAYLOAD, contractAddress: CONTRACT, apiBase: API_BASE
    }, h.deps)).rejects.toMatchObject({ name: "FragmentedStoreError", code: "verify-failed" });
  });

  it("refuses an unconfigured contract or missing signer before any network write", async () => {
    const h = makeHarness();
    await expect(storeFragmentedMetaOnChain({
      lookupIdHash: HASH, smartcontractPayload: PAYLOAD, contractAddress: "", apiBase: API_BASE
    }, h.deps)).rejects.toBeInstanceOf(FragmentedStoreError);
    const noSigner = makeHarness({ signer: null });
    await expect(storeFragmentedMetaOnChain({
      lookupIdHash: HASH, smartcontractPayload: PAYLOAD, contractAddress: CONTRACT, apiBase: API_BASE
    }, noSigner.deps)).rejects.toMatchObject({ code: "missing-signer" });
    expect(noSigner.fetchFn).not.toHaveBeenCalled();
  });
});
