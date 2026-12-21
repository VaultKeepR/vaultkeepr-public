import { describe, it, expect, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { formatProofMessage } from "@/lib/proofMessage";

import { getPremiumStore } from "./store";
import { GET } from "./route";

const PREMIUM_STORE_DIR = mkdtempSync(join(tmpdir(), "vk-premium-dated-"));
process.env.PREMIUM_STORE_DIR = PREMIUM_STORE_DIR;
const UNTIL = "2099-01-01T00:00:00.000Z";
const FIVE_MIN = 5 * 60 * 1000;

const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());

afterAll(() => {
  rmSync(PREMIUM_STORE_DIR, { recursive: true, force: true });
  delete process.env.PREMIUM_STORE_DIR;
});

function licence(params: Record<string, string>) {
  const url = new URL("http://localhost/api/premium");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return GET(new NextRequest(url));
}

describe("GET /api/premium: dated owner proof", () => {
  // Without a valid proof the route answers premiumUntil: null, as for an account with no licence.
  // So the licence is set first: an accepted proof shows it, a refused one never does.
  getPremiumStore().set(owner.address.toLowerCase(), UNTIL);

  it("shows the licence to a proof the owner signed now for 'licence'", async () => {
    const message = formatProofMessage(owner.address, "licence", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await licence({ userId: owner.address, signature, message });
    expect((await res.json()).premiumUntil).toBe(UNTIL);
  });

  it("hides the licence from a proof made for another action", async () => {
    const message = formatProofMessage(owner.address, "read", Date.now());
    const signature = await owner.signMessage({ message });
    const res = await licence({ userId: owner.address, signature, message });
    expect((await res.json()).premiumUntil).toBeNull();
  });

  it("hides the licence from a stale proof", async () => {
    const message = formatProofMessage(owner.address, "licence", Date.now() - FIVE_MIN - 1000);
    const signature = await owner.signMessage({ message });
    const res = await licence({ userId: owner.address, signature, message });
    expect((await res.json()).premiumUntil).toBeNull();
  });

  it("hides the licence from a proof signed by someone else", async () => {
    const message = formatProofMessage(owner.address, "licence", Date.now());
    const signature = await stranger.signMessage({ message });
    const res = await licence({ userId: owner.address, signature, message });
    expect((await res.json()).premiumUntil).toBeNull();
  });

  it("still shows the licence to the legacy opening message during the transition", async () => {
    const message = `VaultKeepR:${owner.address}`;
    const signature = await owner.signMessage({ message });
    const res = await licence({ userId: owner.address, signature, message });
    expect((await res.json()).premiumUntil).toBe(UNTIL);
  });
});
