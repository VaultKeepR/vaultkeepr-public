vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";

// Regression for the real web path, which the route tests with forged bodies never exercised: the browser client
// (legacyArmClient) arms against the real POST route, then the heir page's own opening path reads the real GET route,
// parses the stored bundle string and decrypts the part. D1 made every arm fail in 400; D2 handed the bundle string
// straight to a function that reads an object. This file fails on either defect.
const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-web-path-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";

let claimedBy = "0x0000000000000000000000000000000000000000";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function readContract(args: { functionName: string; args?: readonly unknown[] }) {
  if (args.functionName !== "getLegacy") throw new Error(`unexpected readContract ${args.functionName}`);
  const day = BigInt(86400);
  const now = BigInt(Math.floor(Date.now() / 1000));
  const lastHeartbeat = now - BigInt(40) * day;
  return [
    "",
    BigInt(30) * day,
    BigInt(7) * day,
    lastHeartbeat,
    lastHeartbeat,
    true,
    claimedBy !== ZERO_ADDRESS,
    claimedBy,
    BigInt(1),
  ];
}

vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({
      verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args),
      readContract: (args: { functionName: string; args?: readonly unknown[] }) => readContract(args),
    }),
  };
});

import { GET, POST } from "./route";
import { armWebLegacy } from "@/lib/legacyArmClient";
import { fetchLegacyPart } from "@/lib/legacyPart";
import { deriveLegacyLatestKey } from "@vaultkeepr/legacy";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const MASTER_KEY = "0x" + "ab".repeat(32);
const VAULT_SECRET_KEY = "cd".repeat(32);
const VAULT_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const USER_OP_HASH = ("0x" + "1".repeat(64)) as `0x${string}`;
const TX_HASH = ("0x" + "2".repeat(64)) as `0x${string}`;

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
});

/** Routes the client's relative fetches to the real route handlers, without rewriting any request field. */
function installEnvelopeFetchAdapter(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, "http://localhost");
    if (url.pathname !== "/api/legacy/envelope") {
      throw new Error(`unexpected request ${url.pathname}`);
    }
    const method = (init?.method ?? "GET").toUpperCase();
    const request = new NextRequest(url.toString(), {
      method,
      headers: init?.headers,
      body: method === "POST" ? (init?.body as string) : undefined,
    });
    return method === "POST" ? POST(request) : GET(request);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

describe("legacy web path (arm then claim then open)", () => {
  it("arms with the real web client and opens the heir's part through the real GET and page path", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heir = privateKeyToAccount(generatePrivateKey());

    const userOps: Array<{ calls: Array<{ to: Address; data: `0x${string}`; value: bigint }> }> = [];
    const smartAccount = {
      address: owner.address,
      client: {
        sendUserOperation: async (params: { calls: Array<{ to: Address; data: `0x${string}`; value: bigint }> }) => {
          userOps.push(params);
          return USER_OP_HASH;
        },
        waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
      },
    };

    const restoreFetch = installEnvelopeFetchAdapter();
    try {
      const armed = await armWebLegacy({
        ownerAddress: owner.address,
        walletAddress: owner.address,
        masterKeyHex: MASTER_KEY,
        vaultSecretKeyHex: VAULT_SECRET_KEY,
        vaultCid: VAULT_CID,
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Heir", address: heir.address }],
        signMessage: (message) => owner.signMessage({ message }),
        smartAccount,
        appUrl: "http://localhost",
      });

      // D1: the identifier the client sent is the one the route computed and returned, in the on-chain format.
      expect(armed.envelopeCid).toMatch(/^sha256-[0-9a-f]{64}$/);
      expect(userOps).toHaveLength(1);
      expect(armed.claims).toHaveLength(1);

      // D6: the envelope is released only after the on-chain claim recorded for this beneficiary.
      claimedBy = heir.address;
      const lookupKey = deriveLegacyLatestKey(armed.claims[0].secret);

      const envelopeRes = await fetch(`/api/legacy/envelope?cid=${encodeURIComponent(armed.envelopeCid)}`, {
        headers: { "x-legacy-key": lookupKey },
      });
      expect(envelopeRes.status).toBe(200);
      const body = (await envelopeRes.json()) as { bundle?: unknown };
      // The HTTP contract still returns the bundle as a JSON string; the page must parse it before decrypting.
      expect(typeof body.bundle).toBe("string");

      // D2: the same function the heir page calls, on the same GET response.
      const part = await fetchLegacyPart({
        envelopeCid: armed.envelopeCid,
        secret: armed.claims[0].secret,
        heirAddress: heir.address,
      });
      expect(part.masterKey).toBe(MASTER_KEY);
      expect(part.vaultSecretKey).toBe(VAULT_SECRET_KEY);
      expect(part.vaultCid).toBe(VAULT_CID);
    } finally {
      restoreFetch();
    }
  });
});
