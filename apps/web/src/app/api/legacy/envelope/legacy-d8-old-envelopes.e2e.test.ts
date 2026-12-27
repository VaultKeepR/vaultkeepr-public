vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  claimPublicKey,
  createEnvelopeBundle,
  deriveLegacyLatestKey,
  generateClaimSecret,
} from "@vaultkeepr/legacy";

// D8 regression on the real GET /api/legacy/envelope route. Envelopes armed without lookupKeyHashes are not tied
// to any beneficiary: on base 1de20362 the route serves their bundle after any recorded claim, to anyone, with no
// key at all. After D8 they fail closed with 403 and a clear EN/FR "arm again" message, before and after the claim,
// without returning the bundle and without even reading the chain. Envelopes armed with lookupKeyHashes keep the
// D6 behaviour: refused before the claim, refused to another beneficiary, served after their own valid claim.
const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-d8-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const MASTER_KEY = "0x" + "ab".repeat(32);
const REARM_EN = "This legacy envelope is not linked to a beneficiary. The owner must arm inheritance again.";
const REARM_FR = "Cette enveloppe d'héritage n'est pas liée à un bénéficiaire. Le propriétaire doit armer l'héritage à nouveau.";

const claimedBy = new Map<string, string>();

function readContract(args: { functionName: string; args?: readonly unknown[] }) {
  if (args.functionName !== "getLegacy") throw new Error(`unexpected readContract ${args.functionName}`);
  const owner = String(args.args?.[0] ?? "").toLowerCase();
  const day = BigInt(86400);
  const now = BigInt(Math.floor(Date.now() / 1000));
  const lastHeartbeat = now - BigInt(40) * day;
  const claimed = claimedBy.get(owner);
  return [
    "",
    BigInt(30) * day,
    BigInt(7) * day,
    lastHeartbeat,
    lastHeartbeat,
    true,
    claimed !== undefined,
    claimed ?? ZERO_ADDRESS,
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
import { fetchLegacyPart } from "@/lib/legacyPart";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const ownerKey = generatePrivateKey();
const owner = privateKeyToAccount(ownerKey);
grantLegacyPremium(owner.address);

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
});

beforeEach(() => {
  claimedBy.clear();
});

async function proof(address: string) {
  const message = formatProofMessage(address, "legacy-envelope", Date.now());
  return { message, signature: await owner.signMessage({ message }) };
}

async function postEnvelope(bundle: string, latestKeys?: string[]) {
  return POST(
    new NextRequest("http://localhost/api/legacy/envelope", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner: owner.address,
        walletAddress: owner.address,
        bundle,
        ...(latestKeys ? { latestKeys } : {}),
        ...(await proof(owner.address)),
      }),
    }),
  );
}

function getEnvelope(cid: string, key?: string) {
  return GET(
    new NextRequest(`http://localhost/api/legacy/envelope?cid=${encodeURIComponent(cid)}`, {
      headers: key ? { "x-legacy-key": key } : undefined,
    }),
  );
}

function unlinkedBundle(beneficiary: string): string {
  const secret = generateClaimSecret();
  return JSON.stringify(
    createEnvelopeBundle(
      ownerKey,
      [{ address: beneficiary as `0x${string}`, publicKey: claimPublicKey(secret), label: "Heir" }],
      MASTER_KEY,
      "vault-cid-1234567890",
      owner.address,
    ),
  );
}

async function storeUnlinked(): Promise<{ cid: string; beneficiary: string }> {
  const beneficiary = privateKeyToAccount(generatePrivateKey()).address;
  const bundle = unlinkedBundle(beneficiary);
  const res = await postEnvelope(bundle);
  expect(res.status).toBe(200);
  const data = (await res.json()) as { cid: string };
  return { cid: data.cid, beneficiary };
}

function expectRearmRefusal(status: number, body: { error?: unknown; message?: unknown; bundle?: unknown }) {
  expect(status).toBe(403);
  expect(body.error).toBe("legacyErrorEnvelopeRearm");
  expect(typeof body.message).toBe("string");
  expect(body.message as string).toContain(REARM_EN);
  expect(body.message as string).toContain(REARM_FR);
  expect(body.bundle).toBeUndefined();
}

describe("legacy D8 (envelopes without lookupKeyHashes fail closed)", () => {
  it("refuses an unlinked envelope before any claim with the rearm message, without a bundle", async () => {
    const { cid } = await storeUnlinked();
    const res = await getEnvelope(cid);
    const body = (await res.json()) as { error?: unknown; message?: unknown; bundle?: unknown };
    expectRearmRefusal(res.status, body);
  }, 60_000);

  it("refuses an unlinked envelope after a recorded claim to any requester, with or without a key", async () => {
    const { cid, beneficiary } = await storeUnlinked();
    const stranger = privateKeyToAccount(generatePrivateKey());
    const strangerSecret = generateClaimSecret();
    claimedBy.set(owner.address.toLowerCase(), beneficiary);

    const noKey = await getEnvelope(cid);
    expectRearmRefusal(noKey.status, (await noKey.json()) as Record<string, unknown>);

    const withKey = await getEnvelope(cid, deriveLegacyLatestKey(strangerSecret));
    expectRearmRefusal(withKey.status, (await withKey.json()) as Record<string, unknown>);

    const queryKey = await GET(
      new NextRequest(
        `http://localhost/api/legacy/envelope?cid=${encodeURIComponent(cid)}&key=${deriveLegacyLatestKey(generateClaimSecret())}`,
      ),
    );
    expectRearmRefusal(queryKey.status, (await queryKey.json()) as Record<string, unknown>);

    // The reading function used by the page surfaces the stable rearm error, never a decrypted part.
    await expect(
      fetchLegacyPart({
        envelopeCid: cid,
        secret: generateClaimSecret(),
        heirAddress: stranger.address,
        fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, "http://localhost");
          return GET(
            new NextRequest(url.toString(), {
              headers: init?.headers as HeadersInit | undefined,
            }),
          );
        }) as typeof fetch,
      }),
    ).rejects.toThrow("legacyErrorEnvelopeRearm");
  }, 60_000);

  it("keeps serving linked envelopes only after their own claim and refuses other beneficiaries", async () => {
    const heirA = privateKeyToAccount(generatePrivateKey());
    const heirB = privateKeyToAccount(generatePrivateKey());
    const secretA = generateClaimSecret();
    const secretB = generateClaimSecret();
    const bundle = JSON.stringify(
      createEnvelopeBundle(
        ownerKey,
        [
          { address: heirA.address, publicKey: claimPublicKey(secretA), label: "Heir A" },
          { address: heirB.address, publicKey: claimPublicKey(secretB), label: "Heir B" },
        ],
        MASTER_KEY,
        "vault-cid-1234567890",
        owner.address,
      ),
    );
    const latestKeys = [deriveLegacyLatestKey(secretA), deriveLegacyLatestKey(secretB)];
    const stored = await postEnvelope(bundle, latestKeys);
    expect(stored.status).toBe(200);
    const { cid } = (await stored.json()) as { cid: string };

    // Before any claim: both linked keys are refused as unreclaimed.
    for (const key of latestKeys) {
      const res = await getEnvelope(cid, key);
      expect(res.status).toBe(403);
      const body = (await res.json()) as { error?: string; bundle?: unknown };
      expect(body.error).toBe("reclamation requise");
      expect(body.bundle).toBeUndefined();
    }

    // Heir A claims on-chain: A gets the bundle, B is still refused.
    claimedBy.set(owner.address.toLowerCase(), heirA.address);
    const ok = await getEnvelope(cid, latestKeys[0]);
    expect(ok.status).toBe(200);
    const okBody = (await ok.json()) as { bundle?: unknown };
    expect(okBody.bundle).toBe(bundle);

    const other = await getEnvelope(cid, latestKeys[1]);
    expect(other.status).toBe(403);
    const otherBody = (await other.json()) as { error?: string; bundle?: unknown };
    expect(otherBody.error).toBe("reclamation requise");
    expect(otherBody.bundle).toBeUndefined();

    // No key on a linked envelope is also refused.
    const noKey = await getEnvelope(cid);
    expect(noKey.status).toBe(403);
    expect(((await noKey.json()) as { bundle?: unknown }).bundle).toBeUndefined();
  }, 60_000);
});
