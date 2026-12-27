import { vi } from "vitest";
vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { describe, it, expect, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { createEnvelopeBundle, envelopeCidFor, getPublicKeyFromPrivate } from "@vaultkeepr/legacy";
import { POST } from "./route";
import { getLatestEnvelopeForWallet } from "./store";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-owner-binding-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;

const MASTER_KEY = "0x" + "ab".repeat(32);

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
});

function bundleFor(ownerAddress: string, heirKey: string): string {
  const heir = privateKeyToAccount(heirKey as `0x${string}`);
  return JSON.stringify(
    createEnvelopeBundle(
      generatePrivateKey(),
      [{ address: heir.address, publicKey: getPublicKeyFromPrivate(heirKey), label: "Heir" }],
      MASTER_KEY,
      "vault-cid-1234567890",
      ownerAddress as Address,
    ),
  );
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

describe("legacy envelope owner binding", () => {
  it("does not let a signer attach an envelope to another owner's legacy pointer", async () => {
    const signer = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(signer.address);
    const victim = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(victim.address);
    const heirKey = generatePrivateKey();

    const spoofed = bundleFor(victim.address, heirKey);
    const spoofMessage = formatProofMessage(signer.address, "legacy-envelope", Date.now());
    const spoofedRes = await post({
      owner: victim.address,
      walletAddress: signer.address,
      signature: await signer.signMessage({ message: spoofMessage }),
      message: spoofMessage,
      bundle: spoofed,
    });
    expect(spoofedRes.status).toBe(200);
    expect(getLatestEnvelopeForWallet(victim.address)).toBeNull();

    const genuine = bundleFor(victim.address, generatePrivateKey());
    const genuineMessage = formatProofMessage(victim.address, "legacy-envelope", Date.now());
    const genuineRes = await post({
      owner: victim.address,
      walletAddress: victim.address,
      signature: await victim.signMessage({ message: genuineMessage }),
      message: genuineMessage,
      bundle: genuine,
    });
    expect(genuineRes.status).toBe(200);
    expect(getLatestEnvelopeForWallet(victim.address)?.envelopeCid).toBe(envelopeCidFor(genuine));
  });
});
