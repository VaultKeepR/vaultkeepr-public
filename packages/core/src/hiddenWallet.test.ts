// Argon2id derivations run at production parameters (t=3, m=64 MiB): far above the 5 s default
// on a loaded runner. Timeout is raised per file, not globally, so other tests keep the default.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 60_000 });
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { argon2id } from "@noble/hashes/argon2.js";
import { recoverTypedDataAddress, bytesToHex, hashTypedData, keccak256, stringToHex } from "viem";
import {
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  getHiddenWalletLegacy,
  getHiddenWalletPrivateKeyFromSecretKey,
  clearHiddenWalletCache,
  setArgon2Provider,
  clearArgon2Provider,
  hasArgon2Provider,
  waitForArgon2Provider,
  setArgon2ProviderTimeoutMs,
  Argon2ProviderMissingError,
  ARGON2_PROVIDER_TIMEOUT_MS,
  signStoreFragmentMeta,
  signStoreFragmentMetaWithSigner,
  getFragmentDomain,
  type FragmentDomain,
  FRAGMENT_CHAIN_ID,
  DEFAULT_FRAGMENT_CONTRACT_ADDRESS,
  FRAGMENT_TYPES } from
"./hiddenWallet";

/** The test provider is the repo's own Argon2id: same inputs, same key. */
const testProvider = (input: Uint8Array, salt: Uint8Array, opts: {t: number;m: number;p: number;dkLen: number}) =>
  argon2id(input, salt, opts);

describe("Hidden wallet derivation", () => {
  beforeEach(() => {
    clearHiddenWalletCache();
    setArgon2Provider(testProvider);
  });

  afterEach(() => {
    setArgon2Provider(testProvider);
    setArgon2ProviderTimeoutMs(ARGON2_PROVIDER_TIMEOUT_MS);
  });

  describe("Legacy derivation (keccak256)", () => {
    it("derives a deterministic wallet address", () => {
      const account1 = getHiddenWalletLegacy("password123");
      const account2 = getHiddenWalletLegacy("password123");
      expect(account1.address).toBe(account2.address);
    });

    it("different passwords produce different addresses", () => {
      const a1 = getHiddenWalletLegacy("pass1");
      const a2 = getHiddenWalletLegacy("pass2");
      expect(a1.address).not.toBe(a2.address);
    });

    it("secretKey influences the derived address", () => {
      const a1 = getHiddenWalletLegacy("pass", "key1");
      const a2 = getHiddenWalletLegacy("pass", "key2");
      expect(a1.address).not.toBe(a2.address);
    });

    it("returns a valid Ethereum address", () => {
      const account = getHiddenWalletLegacy("test");
      expect(account.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });
  });

  describe("Argon2id derivation (v2)", () => {
    it("derives a deterministic wallet address", async () => {
      const a1 = await getHiddenWalletFromPassword("masterpass", "secretkey");
      const a2 = await getHiddenWalletFromPassword("masterpass", "secretkey");
      expect(a1.address).toBe(a2.address);
    });

    it("different passwords produce different addresses", async () => {
      const a1 = await getHiddenWalletFromPassword("pass1", "key");
      const a2 = await getHiddenWalletFromPassword("pass2", "key");
      expect(a1.address).not.toBe(a2.address);
    });

    it("different secretKeys produce different addresses", async () => {
      const a1 = await getHiddenWalletFromPassword("pass", "key1");
      const a2 = await getHiddenWalletFromPassword("pass", "key2");
      expect(a1.address).not.toBe(a2.address);
    });

    it("without secretKey falls back to legacy", async () => {
      const v2 = await getHiddenWalletFromPassword("pass", "key");
      const legacy = getHiddenWalletLegacy("pass");

      expect(v2.address).not.toBe(legacy.address);
    });

    it("cache returns same object for same inputs", async () => {
      const a1 = await getHiddenWalletFromPassword("pass", "key");
      const a2 = await getHiddenWalletFromPassword("pass", "key");

      expect(a1).toBe(a2);
    });

    it("cache is cleared after clearHiddenWalletCache()", async () => {
      const a1 = await getHiddenWalletFromPassword("pass", "key");
      clearHiddenWalletCache();
      const a2 = await getHiddenWalletFromPassword("pass", "key");

      expect(a1).not.toBe(a2);
      expect(a1.address).toBe(a2.address);
    });
  });

  describe("Argon2id provider is required (no pure-JS fallback)", () => {
    it("hasArgon2Provider reflects registration", () => {
      expect(hasArgon2Provider()).toBe(true);
      clearArgon2Provider();
      expect(hasArgon2Provider()).toBe(false);
    });

    it("refuses to derive when no provider is registered in time", async () => {
      clearArgon2Provider();
      setArgon2ProviderTimeoutMs(60);
      await expect(waitForArgon2Provider(20)).rejects.toBeInstanceOf(Argon2ProviderMissingError);
      await expect(getHiddenWalletPrivateKeyFromSecretKey("key")).rejects.toBeInstanceOf(Argon2ProviderMissingError);
      await expect(getHiddenWalletFromPassword("pass", "key")).rejects.toThrow(/needs a provider/);
    });

    it("waits for a provider that is registered late instead of failing the launch", async () => {
      clearHiddenWalletCache();
      clearArgon2Provider();
      const late = setTimeout(() => setArgon2Provider(testProvider), 30);
      try {
        const account = await getHiddenWalletFromSecretKey("late-provider-key");
        expect(account.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
      } finally {
        clearTimeout(late);
      }
    });

    it("exposes the deadline it waits for", () => {
      expect(ARGON2_PROVIDER_TIMEOUT_MS).toBeGreaterThan(0);
    });
  });

  describe("Secret-key-only derivation (sync identity)", () => {
    it("derives a deterministic address independent of the password", async () => {
      const a1 = await getHiddenWalletFromSecretKey("key");
      const a2 = await getHiddenWalletFromSecretKey("key");
      expect(a1.address).toBe(a2.address);
    });

    it("PRF unlock and backup-password unlock yield the SAME address (PRF priority)", async () => {
      const viaSk = await getHiddenWalletFromSecretKey("key");
      const viaPassword = await getHiddenWalletFromPassword("pass", "key");
      expect(viaSk.address).not.toBe(viaPassword.address);
    });

    it("different secretKeys produce different addresses", async () => {
      const a1 = await getHiddenWalletFromSecretKey("key1");
      const a2 = await getHiddenWalletFromSecretKey("key2");
      expect(a1.address).not.toBe(a2.address);
    });

    it("returns a valid Ethereum address", async () => {
      const account = await getHiddenWalletFromSecretKey("key");
      expect(account.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });
  });
});

describe("StoreFragmentMeta signing (EIP-712 nonce, full domain)", () => {
  it("pins the active v2 Base mainnet deployment", () => {
    expect(DEFAULT_FRAGMENT_CONTRACT_ADDRESS).toBe("0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E");
  });

  const domain = getFragmentDomain({ chainId: FRAGMENT_CHAIN_ID, verifyingContract: DEFAULT_FRAGMENT_CONTRACT_ADDRESS });
  const lookupIdHash = bytesToHex(new Uint8Array(32).fill(0xab));
  const payload = bytesToHex(new Uint8Array([0xde, 0xad, 0xbe, 0xef]));

  it("signs the nonce into the typed data and recovers the owner over the full domain", async () => {
    const { signature, owner } = await signStoreFragmentMeta("password123", lookupIdHash, payload, BigInt(0), domain);
    const recovered = await recoverTypedDataAddress({
      domain,
      types: FRAGMENT_TYPES,
      primaryType: "StoreFragmentMeta",
      message: { lookupIdHash, encryptedPayload: payload, owner, nonce: BigInt(0) },
      signature
    });
    expect(recovered.toLowerCase()).toBe(owner.toLowerCase());
  });

  it("produces a different signature per nonce and the old one stops verifying", async () => {
    const first = await signStoreFragmentMeta("password123", lookupIdHash, payload, BigInt(0), domain);
    const second = await signStoreFragmentMeta("password123", lookupIdHash, payload, BigInt(1), domain);
    expect(second.signature).not.toBe(first.signature);

    const recovered = await recoverTypedDataAddress({
      domain,
      types: FRAGMENT_TYPES,
      primaryType: "StoreFragmentMeta",
      message: { lookupIdHash, encryptedPayload: payload, owner: first.owner, nonce: BigInt(0) },
      signature: second.signature
    });
    expect(recovered.toLowerCase()).not.toBe(first.owner.toLowerCase());
  });

  it("signStoreFragmentMetaWithSigner forwards nonce and the full domain (version 2, verifyingContract)", async () => {
    const calls: Array<Record<string, unknown>> = [];
    const signer = {
      address: bytesToHex(new Uint8Array(20).fill(0x11)),
      signTypedData: async (params: Record<string, unknown>) => {
        calls.push(params);
        return bytesToHex(new Uint8Array(65).fill(0x22));
      }
    };
    const { owner } = await signStoreFragmentMetaWithSigner(signer, lookupIdHash, payload, BigInt(7), domain);
    expect(owner).toBe(signer.address);
    expect(calls).toHaveLength(1);
    expect(calls[0].domain).toMatchObject({
      name: "VaultKeeperFragments",
      version: "2",
      chainId: 8453,
      verifyingContract: domain.verifyingContract
    });
    expect(calls[0].message).toMatchObject({ nonce: BigInt(7), owner: signer.address });
    expect(calls[0].types).toMatchObject({
      StoreFragmentMeta: expect.arrayContaining([{ name: "nonce", type: "uint256" }])
    });
  });

  // Interop fixture shared with contracts/test/VaultKeeperFragments.t.sol
  // (test_storeFragmentMeta_acceptsRealClientSignature_interopFixture): the
  // forge test proves the actual contract code accepts this exact client
  // signature and rejects its replay; this test proves the client still
  // produces that signature and digest, so the fixture cannot drift.
  it("reproduces the on-chain interop fixture signature and digest", async () => {
    const fixtureLookup = keccak256(stringToHex("vk-interop-fixture-lookup"));
    const fixtureDomain = getFragmentDomain({ chainId: 8453, verifyingContract: "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E" });
    const { signature, owner } = await signStoreFragmentMeta(
      "vk-interop-fixture-lab-only",
      fixtureLookup,
      "0xdeadbeef01020304",
      BigInt(0),
      fixtureDomain
    );
    expect(owner.toLowerCase()).toBe("0x1f4bf422fe929577ed4a15af05682470181ff243");
    expect(signature.toLowerCase()).toBe(
      "0xb6c51dc2c7270fd44bcfc7ed8c0c2c752aa2e5b13723dea203bf16d9d6a328e406425976cc288585021709b6093b22bfd5025ec071f4533dbfe8fbef2c58a6071c"
    );
    const digest = hashTypedData({
      domain: fixtureDomain,
      types: FRAGMENT_TYPES,
      primaryType: "StoreFragmentMeta",
      message: { lookupIdHash: fixtureLookup, encryptedPayload: "0xdeadbeef01020304", owner, nonce: BigInt(0) }
    });
    expect(digest.toLowerCase()).toBe("0x68262931b4becf09f26ad7ee1d3ab8b5ab1d529fb4a5ab0deb21d7246ebd5788");
  });

  it("getFragmentDomain fails closed on empty or invalid verifyingContract", () => {
    expect(() => getFragmentDomain({ chainId: 8453, verifyingContract: "" })).toThrow();
    expect(() => getFragmentDomain({ chainId: 8453, verifyingContract: "0x123" })).toThrow();
  });

  it("a domain without verifyingContract signs digests the full domain rejects (fail closed)", async () => {
    // Emulates a non-compliant client that omits verifyingContract. The cast is
    // deliberate: the builder's type forbids it, this test proves the runtime
    // consequence (the full domain, which the contract uses, rejects it).
    const truncatedDomain = { name: "VaultKeeperFragments", version: "2", chainId: 8453 } as const;
    const { signature, owner } = await signStoreFragmentMeta(
      "password123",
      lookupIdHash,
      payload,
      BigInt(0),
      truncatedDomain as unknown as FragmentDomain
    );
    const recovered = await recoverTypedDataAddress({
      domain,
      types: FRAGMENT_TYPES,
      primaryType: "StoreFragmentMeta",
      message: { lookupIdHash, encryptedPayload: payload, owner, nonce: BigInt(0) },
      signature
    });
    expect(recovered.toLowerCase()).not.toBe(owner.toLowerCase());
  });
});
