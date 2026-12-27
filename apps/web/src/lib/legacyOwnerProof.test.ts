import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "./proofMessage";

const DIR = mkdtempSync(join(tmpdir(), "vk-legacy-owner-proof-"));
process.env.PREMIUM_STORE_DIR = DIR;
const paid = privateKeyToAccount(generatePrivateKey());
const free = privateKeyToAccount(generatePrivateKey());

let authorize: typeof import("./legacyOwnerProof").authorizeLegacyOwnerAction;
let premiumStore: typeof import("@/app/api/premium/store");

beforeAll(async () => {
  process.env.PREMIUM_STORE_DIR = DIR;
  premiumStore = await import("@/app/api/premium/store");
  premiumStore.getLicenseKeysStore().set("VK-PAID-0001", {
    premiumUntil: "2099-01-01T00:00:00.000Z",
    email: "paid@example.com",
    tier: "premium",
    walletAddress: paid.address.toLowerCase(),
    createdAt: new Date().toISOString(),
    devices: []
  });
  ({ authorizeLegacyOwnerAction: authorize } = await import("./legacyOwnerProof"));
});

afterAll(() => {
  delete process.env.PREMIUM_STORE_DIR;
  rmSync(DIR, { recursive: true, force: true });
});

async function proof(account: typeof paid, action: string, ts = Date.now()) {
  const message = formatProofMessage(account.address, action, ts);
  return { signature: await account.signMessage({ message }), message };
}

describe("preuve du propriétaire pour les actions d'héritage", () => {
  it("accepte une preuve datée du propriétaire payant", async () => {
    const p = await proof(paid, "legacy-invite");
    const res = await authorize({ ownerAddress: paid.address, ...p, action: "legacyInvite" });
    expect(res.ok).toBe(true);
  });

  it("refuse une preuve absente, expirée ou pour une autre action", async () => {
    expect((await authorize({ ownerAddress: paid.address, action: "legacyInvite" })).ok).toBe(false);
    const old = await proof(paid, "legacy-invite", Date.now() - 6 * 60_000);
    expect((await authorize({ ownerAddress: paid.address, ...old, action: "legacyInvite" })).ok).toBe(false);
    const wrong = await proof(paid, "read");
    expect((await authorize({ ownerAddress: paid.address, ...wrong, action: "legacyInvite" })).ok).toBe(false);
  });

  it("refuse un compte gratuit même avec une preuve valide", async () => {
    const p = await proof(free, "legacy-invite");
    const res = await authorize({ ownerAddress: free.address, ...p, action: "legacyInvite" });
    expect(res.ok).toBe(false);
  });
});
