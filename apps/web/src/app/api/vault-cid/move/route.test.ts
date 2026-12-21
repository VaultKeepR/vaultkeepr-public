import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";

const { mockAuthorize } = vi.hoisted(() => ({ mockAuthorize: vi.fn() }));

vi.mock("@/lib/verifyAutosaveDelegation", () => ({
  verifyAutosaveDelegationSignature: mockAuthorize
}));

// Isolated store and a test secret, set before the route and the store are loaded.
const STORE_DIR = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "vk-move-"));
process.env.VAULT_CID_STORE_DIR = STORE_DIR;
process.env.VAULT_CID_LOOKUP_KEY = "test-only-lookup-secret-0123456789abcdef";

const OWNER_OWN = "0x3b32000000000000000000000000000000000321";
const OWNER_ATTACK = "0x5a5a000000000000000000000000000000005a5a";
const FOREIGN_SA = "0x1111111111111111111111111111111111111111";

let POST: (request: NextRequest) => Promise<Response>;
let store: typeof import("../store");
let ownSaOf: (eoa: string) => Promise<string>;
let OWN_SA: string;

function moveRequest(owner: string, target: string): NextRequest {
  return new NextRequest("https://app.test/api/vault-cid/move", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      walletAddress: owner,
      targetSmartAccount: target,
      delegationSignature: "0xsig",
      sessionId: "s1",
      expiryTimestamp: Math.floor(Date.now() / 1000) + 300
    })
  });
}

beforeAll(async () => {
  ({ POST } = await import("./route"));
  store = await import("../store");
  ({ smartAccountOf: ownSaOf } = await import("@/lib/walletNamespace"));
  OWN_SA = (await ownSaOf(OWNER_OWN)).toLowerCase();
});

afterAll(() => {
  rmSync(STORE_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  mockAuthorize.mockReset();
  mockAuthorize.mockResolvedValue(true);
});

describe("POST /api/vault-cid/move : the target must be the owner's Smart Account", () => {
  it("refuses a foreign target, even when it holds a copy, and leaves the legacy pointer open", async () => {
    store.setCidForWallet(OWNER_ATTACK, "cid-legacy", Date.now());
    store.setCidForWallet(FOREIGN_SA, "cid-foreign-sa", Date.now(), "sa");

    const res = await POST(moveRequest(OWNER_ATTACK, FOREIGN_SA));

    expect(res.status).toBe(403);
    expect(store.pointerMoved(OWNER_ATTACK)).toBeUndefined();
  });

  it("moves the legacy pointer to the owner's own Smart Account, bound to that target", async () => {
    store.setCidForWallet(OWNER_OWN, "cid-legacy", Date.now());
    store.setCidForWallet(OWN_SA, "cid-sa", Date.now(), "sa");

    const res = await POST(moveRequest(OWNER_OWN, OWN_SA));

    expect(res.status).toBe(200);
    expect(store.pointerMoved(OWNER_OWN)).toBe("sa");
    expect(store.pointerMovedTo(OWNER_OWN)).toBe(OWN_SA);
  });

  it("refuses an unauthorized delegation before any other check", async () => {
    mockAuthorize.mockResolvedValueOnce(false);

    const res = await POST(moveRequest(OWNER_OWN, OWN_SA));

    expect(res.status).toBe(401);
  });
});
