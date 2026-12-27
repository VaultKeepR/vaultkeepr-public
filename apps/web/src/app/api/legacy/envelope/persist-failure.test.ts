import { vi } from "vitest";
vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { describe, it, expect, afterAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { createEnvelopeBundle, envelopeCidFor, getPublicKeyFromPrivate } from "@vaultkeepr/legacy";
import { POST } from "./route";
import { getEnvelope } from "./store";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-persist-"));
const BLOCKER = join(TMP_DIR, "not-a-directory");
writeFileSync(BLOCKER, "x");
process.env.VAULT_CID_STORE_DIR = BLOCKER;
process.env.PREMIUM_STORE_DIR = TMP_DIR;

const MASTER_KEY = "0x" + "ab".repeat(32);

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
});

describe("legacy envelope persistence before arming", () => {
  it("fails the store request instead of claiming the envelope was published when the write failed", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heirKey = generatePrivateKey();
    const heir = privateKeyToAccount(heirKey);
    const bundle = JSON.stringify(
      createEnvelopeBundle(
        generatePrivateKey(),
        [{ address: heir.address, publicKey: getPublicKeyFromPrivate(heirKey), label: "Heir" }],
        MASTER_KEY,
        "vault-cid-1234567890",
        owner.address as Address,
      ),
    );
    const message = formatProofMessage(owner.address, "legacy-envelope", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await POST(
      new NextRequest("http://localhost/api/legacy/envelope", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          owner: owner.address,
          walletAddress: owner.address,
          signature,
          message,
          bundle,
          bundleHash: envelopeCidFor(bundle),
        }),
      }),
    );
    const body = (await res.json()) as { cid?: string; error?: string };
    expect(res.status).toBe(503);
    expect(body.cid).toBeUndefined();
    expect(body.error).toBe("legacyErrorEnvelopeUpload");
    expect(getEnvelope(envelopeCidFor(bundle))).toBeNull();
  });
});
