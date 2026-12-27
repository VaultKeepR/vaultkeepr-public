import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { createHash } from "node:crypto";
import {
  fragmentedLookupCandidates,
  fragmentedLookupCandidatesForAddresses
} from "@vaultkeepr/recovery";
import {
  FragmentedStoreError,
  fragmentedStoreOnChain,
  storeFragmentedMetaOnChain
} from "../../background-src/fragmented-onchain.js";

const RECOVERY_ID = "0123456789abcdef0123456789abcdef";
const HASH = createHash("sha256").update(RECOVERY_ID).digest("hex");
const CONTRACT = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";
const API_BASE = "https://vaultkeepr.example";
const OWNER = "0x1111111111111111111111111111111111111111";
const AA = "0x2222222222222222222222222222222222222222";
const PAYLOAD = JSON.stringify({ version: 5, fragmentIndex: 3, ciphertext: "cipher", nonce: "nonce" });
const EXPECTED_HEX = `0x${Buffer.from(PAYLOAD, "utf8").toString("hex")}`;
const SESSION_KEY = "super-secret-session-key";

function makeHarness(overrides: {
  secretKey?: string | null;
  signer?: unknown;
  contractAddress?: string;
  apiBase?: string;
  nonce?: bigint | null;
  ownerOk?: boolean;
  relay?: { ok: boolean; status: number; body: unknown };
} = {}) {
  const order: string[] = [];
  const signer = overrides.signer === undefined
    ? { address: OWNER, signTypedData: vi.fn(async () => "0xsignature") }
    : overrides.signer;
  const getSecretKey = vi.fn(async () =>
    overrides.secretKey === undefined ? SESSION_KEY : overrides.secretKey
  );
  const signerFromKey = vi.fn(async (_key: string) => {
    order.push("signer");
    return signer;
  });
  const getContractAddress = vi.fn(async () =>
    overrides.contractAddress === undefined ? CONTRACT : overrides.contractAddress
  );
  const getApiBase = vi.fn(async () =>
    overrides.apiBase === undefined ? API_BASE : overrides.apiBase
  );
  const getNonce = vi.fn(async () => {
    order.push("nonce");
    return overrides.nonce === undefined ? 7n : overrides.nonce;
  });
  const signMeta = vi.fn(async (..._args: unknown[]) => {
    order.push("sign");
    return { signature: "0xsig", owner: OWNER };
  });
  const waitForOwnership = vi.fn(async () => {
    order.push("wait");
    return overrides.ownerOk === undefined ? true : overrides.ownerOk;
  });
  const relay = overrides.relay ?? { ok: true, status: 200, body: { txHash: "0xtx" } };
  const fetchFn = vi.fn(async (_input: unknown, _init?: unknown) => {
    order.push("relay");
    return {
      ok: relay.ok,
      status: relay.status,
      json: async () => relay.body
    } as unknown as Response;
  });
  return {
    order,
    signer,
    signMeta,
    getSecretKey,
    signerFromKey,
    getContractAddress,
    getApiBase,
    getNonce,
    waitForOwnership,
    fetchFn,
    deps: {
      getSecretKey,
      signerFromKey,
      getContractAddress,
      getApiBase,
      getNonce,
      signMeta,
      waitForOwnership,
      fetch: fetchFn
    }
  };
}

describe("extension background Shamir on-chain store", () => {
  it("reads the nonce, signs EIP-712 with the session key and waits for ownership before success", async () => {
    const h = makeHarness();
    const malicious = {
      type: "FRAGMENTED_STORE_ONCHAIN",
      lookupIdHash: HASH,
      smartcontractPayload: PAYLOAD,
      contractAddress: "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
      apiBase: "https://evil.example",
      chainId: 1
    };

    const result = await fragmentedStoreOnChain(malicious, h.deps);

    expect(result).toEqual({ ok: true, txHash: "0xtx" });
    expect(result).not.toHaveProperty("secretKey");
    expect(h.order).toEqual(["signer", "nonce", "sign", "relay", "wait"]);
    expect(h.getSecretKey).toHaveBeenCalledTimes(1);
    expect(h.signerFromKey).toHaveBeenCalledWith(SESSION_KEY);
    expect(h.getNonce).toHaveBeenCalledWith(HASH, { contractAddress: CONTRACT });
    expect(h.signMeta.mock.calls[0]?.[0]).toBe(h.signer);
    expect(h.signMeta.mock.calls[0]?.[1]).toBe(HASH);
    expect(h.signMeta.mock.calls[0]?.[2]).toBe(EXPECTED_HEX);
    expect(h.signMeta.mock.calls[0]?.[3]).toBe(7n);
    expect(h.signMeta.mock.calls[0]?.[4]).toMatchObject({
      chainId: 8453,
      verifyingContract: CONTRACT
    });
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
    expect(String(init.body)).not.toContain(SESSION_KEY);
    expect(h.waitForOwnership).toHaveBeenCalledWith(HASH, OWNER, { contractAddress: CONTRACT });
  });

  it("rejects malformed messages before reading the session key", async () => {
    for (const message of [
      { type: "FRAGMENTED_STORE_ONCHAIN", lookupIdHash: "bad", smartcontractPayload: PAYLOAD },
      { type: "FRAGMENTED_STORE_ONCHAIN", lookupIdHash: HASH, smartcontractPayload: "" },
      { type: "FRAGMENTED_STORE_ONCHAIN", lookupIdHash: HASH, smartcontractPayload: "x".repeat(65537) }
    ]) {
      const h = makeHarness();
      const result = await fragmentedStoreOnChain(message, h.deps);
      expect(result).toEqual({ ok: false, error: "invalid-request" });
      expect(h.getSecretKey).not.toHaveBeenCalled();
      expect(h.fetchFn).not.toHaveBeenCalled();
    }
  });

  it("fails closed when the session key or signer is unavailable", async () => {
    const locked = makeHarness({ secretKey: null });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, locked.deps))
      .resolves.toEqual({ ok: false, error: "missing-signer" });
    expect(locked.signerFromKey).not.toHaveBeenCalled();
    expect(locked.fetchFn).not.toHaveBeenCalled();

    const noSigner = makeHarness({ signer: null });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, noSigner.deps))
      .resolves.toEqual({ ok: false, error: "missing-signer" });
    expect(noSigner.getNonce).not.toHaveBeenCalled();
    expect(noSigner.fetchFn).not.toHaveBeenCalled();

    const noTypedData = makeHarness({ signer: { address: OWNER } });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, noTypedData.deps))
      .resolves.toEqual({ ok: false, error: "missing-signer" });
  });

  it("refuses an unconfigured contract or unavailable chain nonce before any network write", async () => {
    const unconfigured = makeHarness({ contractAddress: "" });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, unconfigured.deps))
      .resolves.toEqual({ ok: false, error: "not-configured" });
    expect(unconfigured.getNonce).not.toHaveBeenCalled();
    expect(unconfigured.fetchFn).not.toHaveBeenCalled();

    const noNonce = makeHarness({ nonce: null });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, noNonce.deps))
      .resolves.toEqual({ ok: false, error: "nonce-unavailable" });
    expect(noNonce.signMeta).not.toHaveBeenCalled();
    expect(noNonce.fetchFn).not.toHaveBeenCalled();
  });

  it("maps a Premium relay refusal to premium-required and never verifies ownership", async () => {
    const h = makeHarness({
      relay: { ok: false, status: 403, body: { error: "Premium requis pour le Shamir." } }
    });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, h.deps))
      .resolves.toEqual({ ok: false, error: "premium-required" });
    expect(h.waitForOwnership).not.toHaveBeenCalled();
  });

  it("fails on any non-ok relay response", async () => {
    const h = makeHarness({ relay: { ok: false, status: 503, body: { error: "relay down" } } });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, h.deps))
      .resolves.toEqual({ ok: false, error: "relay-failed" });
    expect(h.waitForOwnership).not.toHaveBeenCalled();
  });

  it("reports verify-failed and never success when ownership is not confirmed on-chain", async () => {
    const h = makeHarness({ ownerOk: false });
    await expect(fragmentedStoreOnChain({ lookupIdHash: HASH, smartcontractPayload: PAYLOAD }, h.deps))
      .resolves.toEqual({ ok: false, error: "verify-failed" });
    expect(h.waitForOwnership).toHaveBeenCalledTimes(1);
  });

  it("throws a typed error from the low-level helper for callers that need it", async () => {
    const h = makeHarness({ nonce: null });
    await expect(storeFragmentedMetaOnChain({
      lookupIdHash: HASH,
      smartcontractPayload: PAYLOAD,
      contractAddress: CONTRACT,
      apiBase: API_BASE
    }, {
      getSigner: async () => h.signer as never,
      getNonce: h.getNonce,
      signMeta: h.signMeta,
      waitForOwnership: h.waitForOwnership,
      fetch: h.fetchFn as unknown as typeof fetch
    })).rejects.toBeInstanceOf(FragmentedStoreError);
  });
});

describe("extension on-chain manifest recovery compatibility", () => {
  it("stores under the shared legacy hash that web, iOS, Android and extension recovery all try", () => {
    expect(HASH).toBe(createHash("sha256").update(RECOVERY_ID).digest("hex"));
    const webCandidates = fragmentedLookupCandidates(RECOVERY_ID, AA);
    const mobileAndExtensionCandidates = fragmentedLookupCandidatesForAddresses(RECOVERY_ID, [AA]);
    for (const candidates of [
      webCandidates,
      mobileAndExtensionCandidates,
      fragmentedLookupCandidatesForAddresses(RECOVERY_ID, [])
    ]) {
      expect(candidates).toContain(HASH);
      expect(candidates[candidates.length - 1]).toBe(HASH);
    }
  });

  it("keeps the signing key in the background and exposes only a narrow sensitive message", () => {
    const messaging = readFileSync(
      resolve(import.meta.dirname, "../../background-src/messaging.js"),
      "utf-8"
    );
    const sensitiveBlock = messaging.slice(
      messaging.indexOf("const SENSITIVE_MESSAGE_TYPES"),
      messaging.indexOf("const isPrivateHost")
    );
    expect(sensitiveBlock).toContain('"FRAGMENTED_STORE_ONCHAIN"');
    expect(messaging).toContain('message.type === "FRAGMENTED_STORE_ONCHAIN"');
    expect(messaging).toContain("fragmentedStoreOnChain(message, {");
    expect(messaging).toContain("getContractAddress,");
    expect(messaging).toContain("getApiBase: getApiOrigin");
    expect(messaging).toContain("signerFromKey: getHiddenWalletFromSecretKey");
    const start = messaging.indexOf('message.type === "FRAGMENTED_STORE_ONCHAIN"');
    const end = messaging.indexOf('message.type === "OWNER_PROOF"', start);
    const handler = messaging.slice(start, end);
    expect(handler).not.toMatch(/message\.(contractAddress|apiBase|chainId|fetch)\b/);
  });
});
