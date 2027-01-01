import { describe, expect, it, vi } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { armLegacyFromClient, formatLegacyEnvelopeProof } from "../armClient";
import { decryptFromBundle, parseEnvelopeBundleJson } from "../envelope";
import { deriveClaimPrivateKey } from "../claimSecret";

process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";

const OWNER = "0x1111111111111111111111111111111111111111" as Address;
const HEIR = "0x2222222222222222222222222222222222222222" as Address;
const TX_HASH = ("0x" + "a".repeat(64)) as `0x${string}`;
const USER_OP_HASH = ("0x" + "b".repeat(64)) as `0x${string}`;
const VAULT_SECRET_KEY = "cd".repeat(32);
const MASTER_KEY = "ab".repeat(32);

function makeClientAddressDeriver() {
  return async (privateKeyHex: string) =>
    privateKeyToAccount(privateKeyHex as `0x${string}`).address;
}

function makeSmartAccount(events: string[]) {
  return {
    address: OWNER,
    client: {
      sendUserOperation: vi.fn(async () => {
        events.push("register");
        return USER_OP_HASH;
      }),
      waitForUserOperationReceipt: vi.fn(async () => ({
        success: true,
        receipt: { transactionHash: TX_HASH },
      })),
    },
  };
}

describe("armLegacyFromClient", () => {
  it("uploads a dated owner proof, persists claims before registering, and returns claim links on the public origin", async () => {
    const events: string[] = [];
    const signer = privateKeyToAccount("0x" + "12".repeat(32));
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      events.push(`upload:${url}`);
      const body = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      expect(body.owner).toBe(OWNER);
      expect(body.walletAddress).toBe(signer.address);
      expect(body.message).toBe(formatLegacyEnvelopeProof(signer.address, 1_700_000_000_000));
      expect(body.signature).toBe("0xsig");
      expect(typeof body.bundle).toBe("string");
      expect(typeof body.bundleHash).toBe("string");
      expect(Array.isArray(body.latestKeys)).toBe(true);
      expect((body.latestKeys as string[]).length).toBe(2);
      return new Response(JSON.stringify({ cid: "sha256-" + "c".repeat(64) }), { status: 200 });
    });

    const result = await armLegacyFromClient({
      ownerAddress: OWNER,
      walletAddress: signer.address,
      masterKey: MASTER_KEY,
      vaultSecretKey: VAULT_SECRET_KEY,
      vaultCid: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
      delayDays: 30,
      gracePeriodDays: 7,
      beneficiaries: [
        { label: "Alice", address: HEIR },
        { label: "Bob", email: "bob@example.test" },
      ],
      apiBaseUrl: "https://vaultkeepr.xyz/",
      claimBaseUrl: "https://vaultkeepr.xyz/",
      signMessage: async () => "0xsig",
      smartAccount: makeSmartAccount(events),
      addressForClaimSecret: makeClientAddressDeriver(),
      fetchImpl: fetchMock as unknown as typeof fetch,
      nowMs: () => 1_700_000_000_000,
      onEnvelopeReady: async ({ envelopeCid, claims: readyClaims }) => {
        events.push("persist:" + envelopeCid);
        expect(readyClaims).toHaveLength(2);
        expect(readyClaims[0].claimUrl).toMatch(/^https:\/\/vaultkeepr\.xyz\/legacy\/claim#/);
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toEqual([
      "upload:https://vaultkeepr.xyz/api/legacy/envelope",
      "persist:sha256-" + "c".repeat(64),
      "register",
    ]);
    expect(result.txHash).toBe(TX_HASH);
    expect(result.envelopeCid).toBe("sha256-" + "c".repeat(64));
    expect(result.claims[0].designatedBy).toBe("address");
    expect(result.claims[1].designatedBy).toBe("email");
    expect(result.claims[1].claimUrl).not.toBeNull();

    const bundleJson = JSON.parse(
      String(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body)).bundle)
    );
    const parsed = parseEnvelopeBundleJson(JSON.stringify(bundleJson));
    const opened = decryptFromBundle(
      deriveClaimPrivateKey(result.claims[0].secret),
      HEIR,
      parsed
    );
    expect(opened.masterKey).toBe(MASTER_KEY);
    expect(opened.vaultSecretKey).toBe(VAULT_SECRET_KEY);
  });

  it("throws the server error and registers nothing when the envelope upload is refused", async () => {
    const events: string[] = [];
    const smartAccount = makeSmartAccount(events);
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: "legacyErrorPremiumRequired" }), { status: 403 })
    );
    await expect(
      armLegacyFromClient({
        ownerAddress: OWNER,
        walletAddress: OWNER,
        masterKey: MASTER_KEY,
        vaultSecretKey: VAULT_SECRET_KEY,
        vaultCid: "vault-cid-12345678",
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Alice", address: HEIR }],
        claimBaseUrl: "https://vaultkeepr.xyz",
        signMessage: async () => "0xsig",
        smartAccount,
        addressForClaimSecret: makeClientAddressDeriver(),
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toThrow("legacyErrorPremiumRequired");
    expect(smartAccount.client.sendUserOperation).not.toHaveBeenCalled();
  });

  it("refuses a placeholder CID returned by the upload without registering it", async () => {
    const events: string[] = [];
    const smartAccount = makeSmartAccount(events);
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ cid: "pending:0x111:1700000000" }), { status: 200 })
    );
    await expect(
      armLegacyFromClient({
        ownerAddress: OWNER,
        walletAddress: OWNER,
        masterKey: MASTER_KEY,
        vaultSecretKey: VAULT_SECRET_KEY,
        vaultCid: "vault-cid-12345678",
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Alice", address: HEIR }],
        claimBaseUrl: "https://vaultkeepr.xyz",
        signMessage: async () => "0xsig",
        smartAccount,
        addressForClaimSecret: makeClientAddressDeriver(),
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toThrow("legacyErrorEnvelopeUpload");
    expect(smartAccount.client.sendUserOperation).not.toHaveBeenCalled();
  });

  it("accepts the mobile/extension pattern where masterKey mirrors the stable vault secret key", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ cid: "sha256-" + "d".repeat(64) }), { status: 200 })
    );
    const result = await armLegacyFromClient({
      ownerAddress: OWNER,
      walletAddress: OWNER,
      masterKey: VAULT_SECRET_KEY,
      vaultSecretKey: VAULT_SECRET_KEY,
      vaultCid: "vault-cid-12345678",
      delayDays: 30,
      gracePeriodDays: 7,
      beneficiaries: [{ label: "Alice", address: HEIR }],
      claimBaseUrl: "https://vaultkeepr.xyz",
      signMessage: async () => "0xsig",
      smartAccount: makeSmartAccount([]),
      addressForClaimSecret: makeClientAddressDeriver(),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body)) as { bundle: string };
    const parsed = parseEnvelopeBundleJson(body.bundle);
    const opened = decryptFromBundle(
      deriveClaimPrivateKey(result.claims[0].secret),
      HEIR,
      parsed
    );
    expect(opened.vaultSecretKey).toBe(VAULT_SECRET_KEY);
    expect(opened.masterKey).toBe(VAULT_SECRET_KEY);
  });

  it("trims long runs of trailing slashes without regex backtracking", async () => {
    const slashRun = "/".repeat(50_000);
    const hostileBase = `https://vaultkeepr.xyz${slashRun}x${slashRun}`;
    const normalizedBase = `https://vaultkeepr.xyz${slashRun}x`;
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe(`${normalizedBase}/api/legacy/envelope`);
      return new Response(JSON.stringify({ cid: "sha256-" + "e".repeat(64) }), { status: 200 });
    });

    const result = await armLegacyFromClient({
      ownerAddress: OWNER,
      walletAddress: OWNER,
      masterKey: MASTER_KEY,
      vaultSecretKey: VAULT_SECRET_KEY,
      vaultCid: "vault-cid-12345678",
      delayDays: 30,
      gracePeriodDays: 7,
      beneficiaries: [{ label: "Alice", address: HEIR }],
      apiBaseUrl: hostileBase,
      claimBaseUrl: hostileBase,
      signMessage: async () => "0xsig",
      smartAccount: makeSmartAccount([]),
      addressForClaimSecret: makeClientAddressDeriver(),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.claims[0].claimUrl?.startsWith(`${normalizedBase}/legacy/claim#`)).toBe(true);
  });

  it("rejects a claim base made only of slashes after trimming", async () => {
    const fetchMock = vi.fn();
    await expect(
      armLegacyFromClient({
        ownerAddress: OWNER,
        walletAddress: OWNER,
        masterKey: MASTER_KEY,
        vaultSecretKey: VAULT_SECRET_KEY,
        vaultCid: "vault-cid-12345678",
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Alice", address: HEIR }],
        claimBaseUrl: "/".repeat(10_000),
        signMessage: async () => "0xsig",
        smartAccount: makeSmartAccount([]),
        addressForClaimSecret: makeClientAddressDeriver(),
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toThrow("legacyErrorActivation");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an invalid vault secret key before building or signing anything", async () => {
    const signMessage = vi.fn(async () => "0xsig");
    await expect(
      armLegacyFromClient({
        ownerAddress: OWNER,
        walletAddress: OWNER,
        masterKey: MASTER_KEY,
        vaultSecretKey: "not-hex",
        vaultCid: "vault-cid-12345678",
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Alice", address: HEIR }],
        claimBaseUrl: "https://vaultkeepr.xyz",
        signMessage,
        smartAccount: makeSmartAccount([]),
        addressForClaimSecret: makeClientAddressDeriver(),
      })
    ).rejects.toThrow("legacyErrorNoSecretKey");
    expect(signMessage).not.toHaveBeenCalled();
  });
});
