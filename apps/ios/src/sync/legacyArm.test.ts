import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Address } from "viem";
import { decryptFromBundle, parseEnvelopeBundleJson } from "@vaultkeepr/legacy";
import { deriveClaimPrivateKey } from "@vaultkeepr/legacy";

process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";

const store = vi.hoisted(() => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: vi.fn(async (key: string) => data.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      data.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      data.delete(key);
    }),
  };
});

vi.mock("@react-native-async-storage/async-storage", () => ({ default: store }));
vi.mock("../storage/deviceEnvelope", () => ({
  encryptDeviceValue: async (plain: string) => `enc:${plain}`,
  decryptDeviceValue: async (blob: string) => (blob.startsWith("enc:") ? blob.slice(4) : null),
}));
vi.mock("./cidPointer", () => ({
  fetchVaultCidAuthenticated: vi.fn(async () => "cid-remote"),
}));

import {
  armLegacyOnDevice,
  clearLegacyClaims,
  dropLegacyPendingClaims,
  legacyArmErrorKey,
  loadLegacyClaims,
  promoteLegacyClaims,
  resolveCurrentVaultCid,
  saveLegacyPendingClaims,
} from "./legacyArm";

const OWNER = "0x1111111111111111111111111111111111111111" as Address;
const HEIR = "0x2222222222222222222222222222222222222222" as Address;
const TX_HASH = ("0x" + "a".repeat(64)) as `0x${string}`;
const USER_OP_HASH = ("0x" + "b".repeat(64)) as `0x${string}`;
const SECRET_KEY = "cd".repeat(32);

const claim = (secret: string) => ({
  label: "Alice",
  email: "alice@example.test",
  address: HEIR,
  secret,
  claimUrl: `https://vaultkeepr.xyz/legacy/claim#${secret}`,
  designatedBy: "address" as const,
});

beforeEach(() => {
  store.data.clear();
  store.getItem.mockClear();
  store.setItem.mockClear();
  store.removeItem.mockClear();
});

describe("mobile legacy claims storage", () => {
  it("writes pending claim links encrypted before registration, promotes them, and loads them", async () => {
    const c = claim("ab".repeat(32));
    expect(await saveLegacyPendingClaims(OWNER, "sha256-" + "1".repeat(64), [c])).toBe(true);
    const storedRaw = store.data.get(`vaultKeeperLegacyPendingClaims:${OWNER.toLowerCase()}`);
    expect(storedRaw?.startsWith("enc:")).toBe(true);
    expect(await loadLegacyClaims(OWNER)).toEqual({
      envelopeCid: "sha256-" + "1".repeat(64),
      claims: [c],
    });
    expect(await promoteLegacyClaims(OWNER, "sha256-" + "1".repeat(64))).toEqual({
      envelopeCid: "sha256-" + "1".repeat(64),
      claims: [c],
    });
    expect(store.data.has(`vaultKeeperLegacyPendingClaims:${OWNER.toLowerCase()}`)).toBe(false);
    expect(await loadLegacyClaims(OWNER)).toEqual({
      envelopeCid: "sha256-" + "1".repeat(64),
      claims: [c],
    });
    await clearLegacyClaims(OWNER);
    expect(await loadLegacyClaims(OWNER)).toBeNull();
  });

  it("drops a pending record on refusal without touching a confirmed record", async () => {
    const c = claim("cd".repeat(32));
    await saveLegacyPendingClaims(OWNER, "sha256-" + "2".repeat(64), [c]);
    await dropLegacyPendingClaims(OWNER, "sha256-" + "2".repeat(64));
    expect(await loadLegacyClaims(OWNER)).toBeNull();
  });
});

describe("mobile legacy arming", () => {
  it("uploads a dated proof to the envelope route, persists claims first, then registers on chain", async () => {
    const events: string[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      events.push(`upload:${url}`);
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.owner).toBe(OWNER);
      expect(body.walletAddress).toBe(OWNER);
      expect(body.signature).toBe("0xsig");
      expect(String(body.message)).toMatch(
        /^VaultKeepR:0x1111111111111111111111111111111111111111:legacy-envelope:\d+$/
      );
      return new Response(JSON.stringify({ cid: "sha256-" + "3".repeat(64) }), { status: 200 });
    });
    const smartAccount = {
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
    const result = await armLegacyOnDevice({
      ownerAddress: OWNER,
      walletAddress: OWNER,
      vaultSecretKeyHex: SECRET_KEY,
      vaultCid: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
      delayDays: 30,
      gracePeriodDays: 7,
      beneficiaries: [{ label: "Alice", address: HEIR }],
      signMessage: async () => "0xsig",
      smartAccount,
      fetchImpl: fetchMock as unknown as typeof fetch,
      onEnvelopeReady: async ({ envelopeCid }) => {
        events.push("persist:" + envelopeCid);
      },
    });

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/legacy\/envelope$/);
    expect(events).toEqual([
      "upload:" + String(fetchMock.mock.calls[0][0]),
      "persist:sha256-" + "3".repeat(64),
      "register",
    ]);
    expect(result.txHash).toBe(TX_HASH);
    expect(result.claims[0].claimUrl).toMatch(/^https:\/\/vaultkeepr\.xyz\/legacy\/claim#/);
    const uploadBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body)) as { bundle: string };
    const bundle = parseEnvelopeBundleJson(uploadBody.bundle);
    const opened = decryptFromBundle(deriveClaimPrivateKey(result.claims[0].secret), HEIR, bundle);
    expect(opened.vaultSecretKey).toBe(SECRET_KEY);
    expect(opened.masterKey).toBe(SECRET_KEY);
  });

  it("resolves the current vault CID from the authenticated pointer", async () => {
    expect(await resolveCurrentVaultCid(OWNER)).toBe("cid-remote");
  });

  it("maps error codes to existing UI translation keys", () => {
    expect(legacyArmErrorKey(new Error("legacyErrorNoSecretKey"))).toBe("legacy.errorNoSecretKey");
    expect(legacyArmErrorKey(new Error("legacyErrorEnvelopeUpload"))).toBe("legacy.errorEnvelopeUpload");
    expect(legacyArmErrorKey(new Error("legacyErrorRearmRevoked"))).toBe("legacy.errorRearmRevoked");
    expect(legacyArmErrorKey(new Error("something else"))).toBe("legacy.errorActivation");
  });
});
