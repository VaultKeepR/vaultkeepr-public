vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { getAddress, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-frag-setup-aa-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const aaMock = vi.hoisted(() => ({ calls: 0 }));

vi.mock("../../../../../../../packages/smart-account/src/kernel", async () => {
  const { keccak256, toHex, getAddress } = await import("viem");
  return {
    computeSmartAccountAddress: async (account: { address: string }) => {
      aaMock.calls += 1;
      const hex = keccak256(toHex(`vaultkeepr-aa-v1:${account.address.toLowerCase()}`));
      return getAddress(`0x${hex.slice(26)}`);
    }
  };
});

vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: () => ({
      verifyMessage: (args: Parameters<typeof actual.verifyMessage>[0]) => actual.verifyMessage(args)
    })
  };
});

afterAll(() => {
  delete process.env.VK_REQUIRE_AA_AUTH;
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
});

import { POST } from "./route";
import { getFragmentedStore } from "../store";
import { computeSmartAccountAddress } from "../../../../../../../packages/smart-account/src/kernel";
import { buildFragmentedSetupAuth } from "../../../../lib/vault-web/syncIdentity";
import { formatAutosaveDelegationMessage } from "@/lib/walletDelegationMessages";

const OWNER = privateKeyToAccount(toHex(BigInt(11), { size: 32 }));
const LEGACY = privateKeyToAccount(toHex(BigInt(12), { size: 32 }));

const messageFor = (addr: string) => `VaultKeepR Fragmented Setup:${addr.toLowerCase()}`;
const deriveAA = async (address: string) =>
  computeSmartAccountAddress({ address } as unknown as Parameters<typeof computeSmartAccountAddress>[0]);

function validBody(over: Record<string, unknown> = {}) {
  return {
    lookupIdHash: "b".repeat(64),
    encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
    encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
    threshold: 2,
    total: 3,
    ...over
  };
}

let ipCounter = 0;
function post(body: unknown) {
  ipCounter += 1;
  const req = new NextRequest("https://app.vaultkeepr.xyz/api/fragmented/setup", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "cf-ray": "test", "cf-connecting-ip": `10.1.0.${ipCounter}` }
  });
  return POST(req);
}

beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ Hash: "bafy-test-cid" }), { status: 200 })));
});

beforeEach(() => {
  aaMock.calls = 0;
  delete process.env.VK_REQUIRE_AA_AUTH;
});

describe("fragmented setup — chemin legacy EOA (sans ownerAddress)", () => {
  it("signature EOA valide -> 200 et manifest stocké (comportement inchangé)", async () => {
    const lookup = "1".repeat(64);
    const sig = await LEGACY.signMessage({ message: messageFor(LEGACY.address) });
    const res = await post(validBody({ lookupIdHash: lookup, walletAddress: LEGACY.address, signature: sig }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.manifest.lookupIdHash).toBe(lookup);
    expect(data.manifest.vaultCid).toBe("bafy-test-cid");
    expect(getFragmentedStore().get(lookup)).toBeDefined();
    expect(aaMock.calls).toBe(0);
  });

  it("signature invalide -> 403", async () => {
    const res = await post(validBody({ walletAddress: LEGACY.address, signature: "0xdeadbeef" }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toContain("invalide");
  });

  it("extension-compat: POST sans walletAddress -> 400 inchangé", async () => {
    const res = await post(validBody());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("adresse de compte requise");
  });

  it("ownerAddress seul sans walletAddress -> 400", async () => {
    const res = await post(validBody({ ownerAddress: OWNER.address }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("adresse de compte requise");
  });
});

describe("fragmented setup — chemin AA ({walletAddress: AA, ownerAddress, signature})", () => {
  it("trio AA valide -> 200, sig vérifiée vs owner et recompute match", async () => {
    const lookup = "2".repeat(64);
    const aa = await deriveAA(OWNER.address);
    const sig = await OWNER.signMessage({ message: messageFor(aa) });
    const res = await post(validBody({
      lookupIdHash: lookup,
      walletAddress: aa,
      ownerAddress: OWNER.address,
      signature: sig
    }));
    expect(res.status).toBe(200);
    expect((await res.json()).manifest.lookupIdHash).toBe(lookup);
    expect(getFragmentedStore().get(lookup)).toBeDefined();
    expect(aaMock.calls).toBeGreaterThanOrEqual(1);
  });

  it("contrat client: buildFragmentedSetupAuth (input checksummé) -> message lowercase accepté par la route", async () => {
    const lookup = "4".repeat(64);
    const aa = await deriveAA(OWNER.address);
    const auth = await buildFragmentedSetupAuth(
      { account: OWNER, address: OWNER.address, source: "local" },
      getAddress(aa)
    );
    expect(auth.walletAddress).toBe(aa.toLowerCase());
    const res = await post(validBody({
      lookupIdHash: lookup,
      walletAddress: auth.walletAddress,
      ownerAddress: auth.ownerAddress,
      signature: auth.signature
    }));
    expect(res.status).toBe(200);
    expect(getFragmentedStore().get(lookup)).toBeDefined();
    expect(aaMock.calls).toBeGreaterThanOrEqual(1);
  });

  it("claim AA qui ne recompute pas vers owner -> 403", async () => {
    const aa = await deriveAA(OWNER.address);
    const fakeAA = `0x${"f".repeat(40)}`;
    const sig = await OWNER.signMessage({ message: messageFor(aa) });
    const res = await post(validBody({
      walletAddress: fakeAA,
      ownerAddress: OWNER.address,
      signature: sig
    }));
    expect(res.status).toBe(403);
    expect(aaMock.calls).toBeGreaterThanOrEqual(1);
  });

  it("ownerAddress + walletAddress EOA (ownerAddress=walletAddress) -> 403, pas de contournement", async () => {
    const sig = await LEGACY.signMessage({ message: messageFor(LEGACY.address) });
    const res = await post(validBody({
      walletAddress: LEGACY.address,
      ownerAddress: LEGACY.address,
      signature: sig
    }));
    expect(res.status).toBe(403);
  });
});

describe("fragmented setup — gate VK_REQUIRE_AA_AUTH", () => {
  it("flag=1 rejette le chemin EOA-only même avec signature valide", async () => {
    process.env.VK_REQUIRE_AA_AUTH = "1";
    try {
      const sig = await LEGACY.signMessage({ message: messageFor(LEGACY.address) });
      const res = await post(validBody({ walletAddress: LEGACY.address, signature: sig }));
      expect(res.status).toBe(403);
    } finally {
      delete process.env.VK_REQUIRE_AA_AUTH;
    }
  });

  it("flag=1 accepte le trio AA complet", async () => {
    process.env.VK_REQUIRE_AA_AUTH = "1";
    try {
      const lookup = "3".repeat(64);
      const aa = await deriveAA(OWNER.address);
      const sig = await OWNER.signMessage({ message: messageFor(aa) });
      const res = await post(validBody({
        lookupIdHash: lookup,
        walletAddress: aa,
        ownerAddress: OWNER.address,
        signature: sig
      }));
      expect(res.status).toBe(200);
    } finally {
      delete process.env.VK_REQUIRE_AA_AUTH;
    }
  });
});

describe("fragmented setup — chemin délégation exempté de la gate AA (AA_GATE_EXEMPT_PATHS)", () => {
  it("flag=1 + délégation autosave valide -> 200 (exemption visible, hors gate AA)", async () => {
    process.env.VK_REQUIRE_AA_AUTH = "1";
    try {
      const lookup = "5".repeat(64);
      const sessionId = "vk-aa-delegation-session";
      const expiryTimestamp = Math.floor(Date.now() / 1000) + 600;
      const delegationSignature = await LEGACY.signMessage({
        message: formatAutosaveDelegationMessage(sessionId, expiryTimestamp)
      });
      const res = await post(validBody({
        lookupIdHash: lookup,
        walletAddress: LEGACY.address,
        delegationSignature,
        sessionId,
        expiryTimestamp
      }));
      expect(res.status).toBe(200);
      expect(getFragmentedStore().get(lookup)).toBeDefined();
      expect(aaMock.calls).toBe(0);
    } finally {
      delete process.env.VK_REQUIRE_AA_AUTH;
    }
  });

  it("délégation expirée -> 403 même exempte de la gate", async () => {
    const sessionId = "vk-aa-delegation-expired";
    const expiryTimestamp = Math.floor(Date.now() / 1000) - 600;
    const delegationSignature = await LEGACY.signMessage({
      message: formatAutosaveDelegationMessage(sessionId, expiryTimestamp)
    });
    const res = await post(validBody({
      lookupIdHash: "6".repeat(64),
      walletAddress: LEGACY.address,
      delegationSignature,
      sessionId,
      expiryTimestamp
    }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Délégation expirée");
  });
});
