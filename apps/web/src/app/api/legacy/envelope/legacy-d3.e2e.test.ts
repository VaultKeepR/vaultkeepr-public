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
import { addEntry, decryptVault, hexToBytes, parseVault, type Vault } from "@vaultkeepr/core";
import type { Address } from "viem";

// D3 regression on the real path, with no stand-in payload: a web vault is created with its real
// secretKey, armed through the real web client and envelope route, synced with the real web
// buildSyncPayload, claimed through the real envelope GET, fetched through the real /api/storage/get
// route and opened exactly like the heir page. On base 0d2a9f89 the web writer still seals with the
// session password while the envelope carries only the local master key, so the opening throws
// "Invalid commitment - possible substitution attack".
const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-d3-"));
const IPFS_ORIGIN = "http://127.0.0.1:9";
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.IPFS_API_URL = IPFS_ORIGIN;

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

import { GET as envelopeGet, POST as envelopePost } from "./route";
import { armWebLegacy } from "@/lib/legacyArmClient";
import { fetchLegacyPart } from "@/lib/legacyPart";
import { buildSyncPayload } from "@/lib/vault-web/syncPayload";
import { createVaultWithPassword, sealVaultWithPassword } from "@/lib/vault-web/cryptoOrchestration";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const PASSWORD = "Synthetic-D3-Master-Password-1";
const NEW_PASSWORD = "Synthetic-D3-Master-Password-2";
const VAULT_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const USER_OP_HASH = ("0x" + "1".repeat(64)) as `0x${string}`;
const TX_HASH = ("0x" + "2".repeat(64)) as `0x${string}`;

const payloads = new Map<string, string>();

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.IPFS_API_URL;
});

/** Routes the browser's relative fetches to the real routes and serves the IPFS gateway locally. */
function installFetchAdapter(storageGet: (request: NextRequest) => Promise<Response>): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (raw.startsWith(`${IPFS_ORIGIN}/ipfs/`)) {
      const id = decodeURIComponent(new URL(raw).pathname.slice("/ipfs/".length));
      const payload = payloads.get(id);
      return payload === undefined
        ? new Response("missing", { status: 404 })
        : new Response(payload, { status: 200, headers: { "content-type": "application/json" } });
    }
    const url = new URL(raw, "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.pathname === "/api/legacy/envelope") {
      const request = new NextRequest(url.toString(), {
        method,
        headers: init?.headers,
        body: method === "POST" ? (init?.body as string) : undefined,
      });
      return method === "POST" ? envelopePost(request) : envelopeGet(request);
    }
    if (url.pathname === "/api/storage/get") {
      return storageGet(new NextRequest(url.toString(), { method: "GET" }));
    }
    throw new Error(`unexpected request ${raw}`);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

/**
 * Same opening step as the heir page. On base 0d2a9f89 `openLegacyVaultPayload` does not exist yet:
 * the test then replays the page's original block (direct decryption with `part.masterKey`) so the
 * very same file fails on base at the D3 decryption step instead of at an import.
 */
async function openAsHeirPage(part: unknown, rawPayload: string): Promise<Vault> {
  const mod = (await import("@/lib/legacyPart")) as unknown as {
    openLegacyVaultPayload?: (p: unknown, raw: string) => Promise<Vault>;
  };
  if (typeof mod.openLegacyVaultPayload === "function") {
    return mod.openLegacyVaultPayload(part, rawPayload);
  }
  const encrypted = JSON.parse(rawPayload) as {
    ciphertext: string;
    nonce: string;
    commitment?: string;
    version: number;
  };
  const masterKey = (part as { masterKey: string }).masterKey;
  const vaultJson = decryptVault(
    {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      commitment: encrypted.commitment,
      version: encrypted.version,
    },
    hexToBytes(masterKey.replace(/^0x/, "")),
    { wipeKeyAfterUse: false },
  );
  return parseVault(vaultJson as string);
}

async function fetchPayloadThroughRealRoute(storageGet: (request: NextRequest) => Promise<Response>, cid: string) {
  const res = await fetch(`/api/storage/get?id=${encodeURIComponent(cid)}`);
  expect(res.status).toBe(200);
  return { res, raw: await res.text() };
}

describe("legacy D3 (real web arm, sync, claim and open)", () => {
  it("opens the heir's vault from a real web sync payload, after a later sync and a password change", async () => {
    const { GET: storageGet } = await import("@/app/api/storage/get/route");
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heir = privateKeyToAccount(generatePrivateKey());

    // A real web vault, as created in the interface: it carries its stable secretKey.
    const created = await createVaultWithPassword(PASSWORD);
    const vault = addEntry(created.vault, {
      url: "https://example.test",
      title: "Compte de test",
      username: "ada",
      password: "Synthetic-Entry-Secret-1",
    });
    expect(created.secretKey).toMatch(/^[0-9a-f]{64}$/);

    // Real web sync writer.
    const synced = await buildSyncPayload(PASSWORD, vault);
    payloads.set(VAULT_CID, synced.payloadStr);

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

    const restoreFetch = installFetchAdapter(storageGet);
    try {
      const armed = await armWebLegacy({
        ownerAddress: owner.address,
        walletAddress: owner.address,
        masterKeyHex: `0x${Buffer.from(created.masterKey).toString("hex")}`,
        vaultSecretKeyHex: created.secretKey,
        vaultCid: VAULT_CID,
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Heir", address: heir.address }],
        signMessage: (message) => owner.signMessage({ message }),
        smartAccount,
        appUrl: "http://localhost",
      });
      expect(armed.envelopeCid).toMatch(/^sha256-[0-9a-f]{64}$/);
      expect(userOps).toHaveLength(1);

      // The on-chain legacy is now claimed by the heir (D6 gate): the envelope route only releases the bundle
      // after that recorded claim.
      claimedBy = heir.address;

      // Real claim: envelope route GET, bundle parse, heir part decryption.
      const part = await fetchLegacyPart({
        envelopeCid: armed.envelopeCid,
        secret: armed.claims[0].secret,
        heirAddress: heir.address,
      });
      expect(part.vaultCid).toBe(VAULT_CID);

      // Real /api/storage/get route -> local gateway -> real sync payload -> heir page opening.
      const initial = await fetchPayloadThroughRealRoute(storageGet, part.vaultCid);
      const opened = await openAsHeirPage(part, initial.raw);
      expect(opened.entries).toHaveLength(1);
      expect(opened.entries[0]?.username).toBe("ada");
      expect(opened.entries[0]?.password).toBe("Synthetic-Entry-Secret-1");
      expect(opened.secretKey).toBe(created.secretKey);

      // Later sync: the same vault is edited and sealed again with a fresh random salt.
      const edited = addEntry(vault, {
        url: "https://bank.example.test",
        title: "Banque de test",
        username: "ada.bank",
        password: "Synthetic-Entry-Secret-2",
      });
      const secondSync = await buildSyncPayload(PASSWORD, edited);
      expect(JSON.parse(secondSync.payloadStr).salt).not.toBe(JSON.parse(synced.payloadStr).salt);
      const reopenedAfterSync = await openAsHeirPage(part, secondSync.payloadStr);
      expect(reopenedAfterSync.entries).toHaveLength(2);
      expect(reopenedAfterSync.entries[1]?.username).toBe("ada.bank");

      // Password change: the local vault is re-sealed under a new master password (fresh payload
      // salt and master key), the vault secretKey itself stays stable.
      const resealed = await sealVaultWithPassword(edited, NEW_PASSWORD);
      expect(JSON.parse(resealed.payloadJson).ciphertext).not.toBe(JSON.parse(created.payloadJson).ciphertext);
      expect(edited.secretKey).toBe(created.secretKey);
      const thirdSync = await buildSyncPayload(NEW_PASSWORD, edited);
      const reopenedAfterPassword = await openAsHeirPage(part, thirdSync.payloadStr);
      expect(reopenedAfterPassword.entries).toHaveLength(2);
      expect(reopenedAfterPassword.entries[1]?.password).toBe("Synthetic-Entry-Secret-2");
    } finally {
      restoreFetch();
      payloads.clear();
    }
  }, 180_000);

  it("refuses to arm a vault without a stable account key, with a clear error", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heir = privateKeyToAccount(generatePrivateKey());
    const legacyVault = addEntry(createdWithoutSecretKey(), {
      url: "https://old.example.test",
      title: "Old vault",
      username: "old",
      password: "old-secret",
    });
    // A legacy vault without secretKey still syncs with the password fallback.
    const payload = await buildSyncPayload(PASSWORD, legacyVault);
    expect(JSON.parse(payload.payloadStr).ciphertext).toMatch(/^[0-9a-f]+$/);
    payloads.set(VAULT_CID, payload.payloadStr);

    const restoreFetch = installFetchAdapter(async () => new Response("should not be called", { status: 500 }));
    try {
      await expect(
        armWebLegacy({
          ownerAddress: owner.address,
          walletAddress: owner.address,
          masterKeyHex: `0x${"ab".repeat(32)}`,
          vaultSecretKeyHex: "",
          vaultCid: VAULT_CID,
          delayDays: 30,
          gracePeriodDays: 7,
          beneficiaries: [{ label: "Heir", address: heir.address }],
          signMessage: (message) => owner.signMessage({ message }),
          smartAccount: {
            address: owner.address,
            client: {
              sendUserOperation: async () => USER_OP_HASH,
              waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
            },
          },
          appUrl: "http://localhost",
        }),
      ).rejects.toThrow("legacyErrorNoSecretKey");
    } finally {
      restoreFetch();
      payloads.clear();
    }
  }, 120_000);
});

function createdWithoutSecretKey(): Vault {
  const vault: Vault = {
    version: 2,
    createdAt: "2026-12-14T00:00:00.000Z",
    entries: [],
    folders: [],
    documents: [],
    cloudFiles: [],
    cloudFolders: [],
  };
  return vault;
}
