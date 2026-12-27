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
import { createEnvelopeBundle } from "@vaultkeepr/legacy";
import { getPublicKeyFromPrivate } from "@vaultkeepr/legacy";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-envelope-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";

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
    true,
    "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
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
import { envelopeCidFor } from "./bundle";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const ownerKey = generatePrivateKey();
const owner = privateKeyToAccount(ownerKey);
grantLegacyPremium(owner.address);
const heirKey = generatePrivateKey();
const heir = privateKeyToAccount(heirKey);
const stranger = privateKeyToAccount(generatePrivateKey());
const MASTER_KEY = "0x" + "ab".repeat(32);

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
});

function bundleFor(ownerAddress: string, beneficiaryAddress: string): string {
  return JSON.stringify(
    createEnvelopeBundle(
      ownerKey,
      [{ address: beneficiaryAddress as `0x${string}`, publicKey: getPublicKeyFromPrivate(heirKey), label: "Heir" }],
      MASTER_KEY,
      "vault-cid-1234567890",
      ownerAddress as `0x${string}`,
    ),
  );
}

async function proof(signer: typeof owner, address: string, action: string, at: number) {
  const message = formatProofMessage(address, action, at);
  return { signature: await signer.signMessage({ message }), message };
}

function post(body: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/legacy/envelope", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function read(cid: string) {
  return GET(new NextRequest(`http://localhost/api/legacy/envelope?cid=${encodeURIComponent(cid)}`));
}

describe("legacy envelope store", () => {
  it("stores a well-formed envelope and hands back its content identifier", async () => {
    const bundle = bundleFor(owner.address, heir.address);
    const p = await proof(owner, owner.address, "legacy-envelope", Date.now());
    const res = await post({ owner: owner.address, walletAddress: owner.address, bundle, ...p });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { cid: string; beneficiaryCount: number };
    expect(data.cid).toBe(envelopeCidFor(bundle));
    expect(data.cid.startsWith("sha256-")).toBe(true);
    expect(data.beneficiaryCount).toBe(1);

    // D8: this envelope was stored without lookup keys, so it is not tied to a beneficiary. The route used to
    // serve it back once any claim existed; it now fails closed and asks the owner to arm inheritance again.
    const back = await read(data.cid);
    expect(back.status).toBe(403);
    const body = (await back.json()) as { error?: string; bundle?: unknown };
    expect(body.error).toBe("legacyErrorEnvelopeRearm");
    expect(body.bundle).toBeUndefined();
  });

  it("refuses a proof made for another action", async () => {
    const bundle = bundleFor(owner.address, heir.address);
    const p = await proof(owner, owner.address, "upload", Date.now());
    expect((await post({ owner: owner.address, walletAddress: owner.address, bundle, ...p })).status).toBe(403);
  });

  it("refuses a proof signed by another account", async () => {
    const bundle = bundleFor(owner.address, heir.address);
    const p = await proof(stranger, owner.address, "legacy-envelope", Date.now());
    expect((await post({ owner: owner.address, walletAddress: owner.address, bundle, ...p })).status).toBe(403);
  });

  it("refuses an envelope built for another account", async () => {
    const bundle = bundleFor(stranger.address, heir.address);
    const p = await proof(owner, owner.address, "legacy-envelope", Date.now());
    const res = await post({ owner: owner.address, walletAddress: owner.address, bundle, ...p });
    expect(res.status).toBe(400);
  });

  it("refuses an envelope with no heir, a bad ciphertext or a placeholder identifier", async () => {
    const p = await proof(owner, owner.address, "legacy-envelope", Date.now());
    const empty = JSON.stringify({ version: 1, owner: owner.address, envelopes: {}, createdAt: Date.now() });
    expect((await post({ owner: owner.address, walletAddress: owner.address, bundle: empty, ...p })).status).toBe(400);

    const parsed = JSON.parse(bundleFor(owner.address, heir.address));
    parsed.envelopes[heir.address.toLowerCase()].ciphertext = "zz";
    expect(
      (await post({ owner: owner.address, walletAddress: owner.address, bundle: JSON.stringify(parsed), ...p })).status,
    ).toBe(400);

    const pending = JSON.stringify({ version: 1, owner: owner.address, envelopes: "pending:x", createdAt: 1 });
    expect((await post({ owner: owner.address, walletAddress: owner.address, bundle: pending, ...p })).status).toBe(400);
  });

  it("refuses a bundleHash that does not match the bundle", async () => {
    const bundle = bundleFor(owner.address, heir.address);
    const p = await proof(owner, owner.address, "legacy-envelope", Date.now());
    const res = await post({
      owner: owner.address,
      walletAddress: owner.address,
      bundle,
      bundleHash: "sha256-" + "0".repeat(64),
      ...p,
    });
    expect(res.status).toBe(400);
  });

  it("refuses a request with no proof, an unknown identifier or a malformed one", async () => {
    const bundle = bundleFor(owner.address, heir.address);
    expect((await post({ owner: owner.address, walletAddress: owner.address, bundle })).status).toBe(403);
    expect((await read("sha256-" + "0".repeat(64))).status).toBe(404);
    expect((await read("nope")).status).toBe(400);
  });
});
