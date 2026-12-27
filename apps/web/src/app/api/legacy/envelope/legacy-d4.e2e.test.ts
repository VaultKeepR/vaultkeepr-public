vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { describe, it, expect, afterAll, beforeEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { addEntry, type Vault } from "@vaultkeepr/core";
import type { Address } from "viem";

// D4 regression on the real path: a web vault is armed (real armWebLegacy and envelope route), then an entry
// is added and the vault is synced again through the real web writer (buildSyncPayload) and the real upload route
// that moves the managed pointer. The heir opens the envelope with the claim secret and resolves the latest CID
// through the opaque lookup key derived from that secret, then opens the vault and must find the new entry.
// On base fe602c04 there is no latest pointer: the heir stays on the arm-time snapshot and the new entry is missing.
const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-d4-"));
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
    BigInt(2),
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
import { POST as uploadPost } from "@/app/api/ipfs/upload/route";
import { armWebLegacy } from "@/lib/legacyArmClient";
import * as legacyPart from "@/lib/legacyPart";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";
import { buildSyncPayload } from "@/lib/vault-web/syncPayload";
import { createVaultWithPassword } from "@/lib/vault-web/cryptoOrchestration";

const PASSWORD = "Synthetic-D4-Master-Password-1";
const CID_INITIAL = "bafybeieornpslbua6p6i467azmrlbzhffhovqye554scgy4xopi6byaqda";
const CID_LATER = "bafybeieyhtw3anaeh3dyautazzzamwje7aqelg7a5gxgfhgbrkwkv5j7pm";
const CID_PERSONAL = "bafybeib64ujbeqjvjrynnsqqxzgiskjsboyi4fjnko7uu2ktmphh4bfbki";
const USER_OP_HASH = ("0x" + "1".repeat(64)) as `0x${string}`;
const TX_HASH = ("0x" + "2".repeat(64)) as `0x${string}`;

const payloads = new Map<string, string>();
const uploadQueue: Array<{ cid: string; payload: string }> = [];

// Dynamically loaded only on the candidate: on base fe602c04 these route files do not exist yet, so the same
// test file still runs there and fails at the missing latest entry instead of at an import.
const latestReadModules = (import.meta as any).glob("../latest/route.ts") as Record<string, () => Promise<any>>;
const latestUpdateModules = (import.meta as any).glob("../latest/update/route.ts") as Record<string, () => Promise<any>>;

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.IPFS_API_URL;
});

beforeEach(() => {
  payloads.clear();
  uploadQueue.length = 0;
  claimedBy = ZERO_ADDRESS;
});

function installFetchAdapter(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (raw.startsWith(`${IPFS_ORIGIN}/api/v0/add`)) {
      const next = uploadQueue.shift();
      if (!next) return new Response("no queued upload", { status: 500 });
      payloads.set(next.cid, next.payload);
      return new Response(JSON.stringify({ Hash: next.cid }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (raw.startsWith(`${IPFS_ORIGIN}/ipfs/`)) {
      const id = decodeURIComponent(new URL(raw).pathname.slice("/ipfs/".length));
      const payload = payloads.get(id);
      return payload === undefined
        ? new Response("missing", { status: 404 })
        : new Response(payload, { status: 200, headers: { "content-type": "application/json" } });
    }
    const url = new URL(raw, "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    const request = new NextRequest(url.toString(), {
      method,
      headers: init?.headers,
      body: method === "POST" ? (init?.body as string) : undefined,
    });
    if (url.pathname === "/api/legacy/envelope") {
      return method === "POST" ? envelopePost(request) : envelopeGet(request);
    }
    if (url.pathname === "/api/ipfs/upload") {
      return uploadPost(request);
    }
    if (url.pathname === "/api/storage/get") {
      const { GET: storageGet } = await import("@/app/api/storage/get/route");
      return storageGet(request);
    }
    if (url.pathname === "/api/legacy/latest") {
      const loader = Object.values(latestReadModules)[0];
      if (!loader) return new Response(JSON.stringify({ error: "introuvable" }), { status: 404 });
      const mod = await loader();
      return mod.POST(request);
    }
    if (url.pathname === "/api/legacy/latest/update") {
      const loader = Object.values(latestUpdateModules)[0];
      if (!loader) return new Response(JSON.stringify({ error: "introuvable" }), { status: 404 });
      const mod = await loader();
      return mod.POST(request);
    }
    throw new Error(`unexpected request ${method} ${raw}`);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

/** On base fe602c04 resolveLatestVaultCid does not exist: the heir stays on the snapshot, like the old page. */
async function resolveLikeHeirPage(secret: string, snapshotCid: string, fetchImpl?: typeof fetch) {
  const mod = legacyPart as unknown as {
    resolveLatestVaultCid?: (input: {
      secret: string;
      snapshotCid: string;
      fetchImpl?: typeof fetch;
    }) => Promise<{ cid: string; source: "latest" | "snapshot"; stale: boolean }>;
  };
  if (typeof mod.resolveLatestVaultCid === "function") {
    return mod.resolveLatestVaultCid({ secret, snapshotCid, fetchImpl });
  }
  return { cid: snapshotCid, source: "snapshot" as const, stale: false };
}

function makeSmartAccount(owner: ReturnType<typeof privateKeyToAccount>) {
  return {
    address: owner.address,
    client: {
      sendUserOperation: async () => USER_OP_HASH,
      waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
    },
  };
}

async function signUpload(owner: ReturnType<typeof privateKeyToAccount>) {
  const message = formatProofMessage(owner.address, "upload", Date.now());
  return { signature: await owner.signMessage({ message }), message };
}

async function openWithPart(part: Awaited<ReturnType<typeof legacyPart.fetchLegacyPart>>, raw: string): Promise<Vault> {
  return legacyPart.openLegacyVaultPayload(part, raw);
}

async function fetchRaw(cid: string): Promise<string> {
  const res = await fetch(`/api/storage/get?id=${encodeURIComponent(cid)}`);
  expect(res.status).toBe(200);
  return res.text();
}

describe("legacy D4 (latest synced vault after arming)", () => {
  it("finds an entry added after arming through the real managed sync pointer, for every beneficiary", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heir1 = privateKeyToAccount(generatePrivateKey());
    const heir2 = privateKeyToAccount(generatePrivateKey());
    const created = await createVaultWithPassword(PASSWORD);
    const vault = addEntry({ ...created.vault, secretKey: created.secretKey }, {
      url: "https://example.test",
      title: "Compte initial",
      username: "ada",
      password: "Synthetic-Entry-Initial",
    });
    const first = await buildSyncPayload(PASSWORD, vault);
    payloads.set(CID_INITIAL, first.payloadStr);

    const restoreFetch = installFetchAdapter();
    try {
      const armed = await armWebLegacy({
        ownerAddress: owner.address,
        walletAddress: owner.address,
        masterKeyHex: `0x${Buffer.from(created.masterKey).toString("hex")}`,
        vaultSecretKeyHex: created.secretKey,
        vaultCid: CID_INITIAL,
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [
          { label: "Heir 1", address: heir1.address },
          { label: "Heir 2", address: heir2.address },
        ],
        signMessage: (message) => owner.signMessage({ message }),
        smartAccount: makeSmartAccount(owner),
        appUrl: "http://localhost",
      });
      expect(armed.claims).toHaveLength(2);

      // Entry added after arming, then a real web sync through the real upload route (managed pointer write).
      const edited = addEntry(vault, {
        url: "https://bank.example.test",
        title: "Compte ajoute apres armement",
        username: "ada.bank",
        password: "Synthetic-Entry-Later",
      });
      const second = await buildSyncPayload(PASSWORD, edited);
      uploadQueue.push({ cid: CID_LATER, payload: second.payloadStr });
      const upload = await fetch("/api/ipfs/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          encryptedPayload: second.payloadStr,
          walletAddress: owner.address,
          ...(await signUpload(owner)),
        }),
      });
      expect(upload.status).toBe(200);
      const uploadBody = (await upload.json()) as { cid: string; pointerWritten: boolean };
      expect(uploadBody).toEqual(expect.objectContaining({ cid: CID_LATER, pointerWritten: true }));

      for (const [heir, claim] of [
        [heir1, armed.claims[0]],
        [heir2, armed.claims[1]],
      ] as const) {
        // Each heir of this simulated legacy claims in turn: the on-chain contract records that beneficiary
        // (D6 gate releases the bundle/latest pointer only for the recorded claimant).
        claimedBy = heir.address;
        const part = await legacyPart.fetchLegacyPart({
          envelopeCid: armed.envelopeCid,
          secret: claim.secret,
          heirAddress: heir.address as Address,
        });
        expect(part.vaultCid).toBe(CID_INITIAL);

        const resolved = await resolveLikeHeirPage(claim.secret, part.vaultCid);
        const opened = await openWithPart(part, await fetchRaw(resolved.cid));
        expect(opened.entries).toHaveLength(2);
        expect(opened.entries[1]?.username).toBe("ada.bank");
        expect(opened.entries[1]?.password).toBe("Synthetic-Entry-Later");
        expect(resolved.source).toBe("latest");
        expect(resolved.cid).toBe(CID_LATER);
      }
    } finally {
      restoreFetch();
    }
  }, 180_000);

  it("keeps the arm-time CID when the owner never synced again", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heir = privateKeyToAccount(generatePrivateKey());
    const created = await createVaultWithPassword(PASSWORD);
    const vault = addEntry({ ...created.vault, secretKey: created.secretKey }, {
      url: "https://example.test",
      title: "Compte initial",
      username: "ada",
      password: "Synthetic-Entry-Initial",
    });
    const first = await buildSyncPayload(PASSWORD, vault);
    payloads.set(CID_INITIAL, first.payloadStr);
    const restoreFetch = installFetchAdapter();
    try {
      const armed = await armWebLegacy({
        ownerAddress: owner.address,
        walletAddress: owner.address,
        masterKeyHex: `0x${Buffer.from(created.masterKey).toString("hex")}`,
        vaultSecretKeyHex: created.secretKey,
        vaultCid: CID_INITIAL,
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Heir", address: heir.address }],
        signMessage: (message) => owner.signMessage({ message }),
        smartAccount: makeSmartAccount(owner),
        appUrl: "http://localhost",
      });
      claimedBy = heir.address;
      const part = await legacyPart.fetchLegacyPart({
        envelopeCid: armed.envelopeCid,
        secret: armed.claims[0].secret,
        heirAddress: heir.address as Address,
      });
      const resolved = await resolveLikeHeirPage(armed.claims[0].secret, part.vaultCid);
      expect(resolved).toEqual({ cid: CID_INITIAL, source: "snapshot", stale: false });
      const opened = await openWithPart(part, await fetchRaw(resolved.cid));
      expect(opened.entries).toHaveLength(1);
    } finally {
      restoreFetch();
    }
  }, 120_000);

  it("personal-node update records the synced CID with an owner proof, and a failed lookup falls back with a warning", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heir = privateKeyToAccount(generatePrivateKey());
    const created = await createVaultWithPassword(PASSWORD);
    const vault = addEntry({ ...created.vault, secretKey: created.secretKey }, {
      url: "https://example.test",
      title: "Compte initial",
      username: "ada",
      password: "Synthetic-Entry-Initial",
    });
    const first = await buildSyncPayload(PASSWORD, vault);
    payloads.set(CID_INITIAL, first.payloadStr);
    const restoreFetch = installFetchAdapter();
    try {
      const armed = await armWebLegacy({
        ownerAddress: owner.address,
        walletAddress: owner.address,
        masterKeyHex: `0x${Buffer.from(created.masterKey).toString("hex")}`,
        vaultSecretKeyHex: created.secretKey,
        vaultCid: CID_INITIAL,
        delayDays: 30,
        gracePeriodDays: 7,
        beneficiaries: [{ label: "Heir", address: heir.address }],
        signMessage: (message) => owner.signMessage({ message }),
        smartAccount: makeSmartAccount(owner),
        appUrl: "http://localhost",
      });

      // Personal node: the new payload is only on the owner's node, no managed pointer write.
      const edited = addEntry(vault, {
        url: "https://personal.example.test",
        title: "Compte noeud perso",
        username: "ada.perso",
        password: "Synthetic-Entry-Personal",
      });
      const second = await buildSyncPayload(PASSWORD, edited);
      payloads.set(CID_PERSONAL, second.payloadStr);

      const message = formatProofMessage(owner.address, "legacy-latest", Date.now());
      const signature = await owner.signMessage({ message });
      const update = await fetch("/api/legacy/latest/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ walletAddress: owner.address, cid: CID_PERSONAL, signature, message }),
      });
      expect(update.status).toBe(200);

      claimedBy = heir.address;
      const part = await legacyPart.fetchLegacyPart({
        envelopeCid: armed.envelopeCid,
        secret: armed.claims[0].secret,
        heirAddress: heir.address as Address,
      });
      const resolved = await resolveLikeHeirPage(armed.claims[0].secret, part.vaultCid);
      expect(resolved).toEqual({ cid: CID_PERSONAL, source: "latest", stale: false });
      const opened = await openWithPart(part, await fetchRaw(resolved.cid));
      expect(opened.entries).toHaveLength(2);
      expect(opened.entries[1]?.password).toBe("Synthetic-Entry-Personal");

      // Offline / failed lookup: the heir keeps the arm-time snapshot and the page can show its warning.
      const offline = await resolveLikeHeirPage(
        armed.claims[0].secret,
        part.vaultCid,
        (async () => {
          throw new TypeError("network down");
        }) as typeof fetch,
      );
      expect(offline).toEqual({ cid: CID_INITIAL, source: "snapshot", stale: true });

      // A proof for another action is refused by the update route.
      const wrongMessage = formatProofMessage(owner.address, "upload", Date.now());
      const wrongSignature = await owner.signMessage({ message: wrongMessage });
      const refused = await fetch("/api/legacy/latest/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          walletAddress: owner.address,
          cid: CID_LATER,
          signature: wrongSignature,
          message: wrongMessage,
        }),
      });
      expect(refused.status).toBe(403);
    } finally {
      restoreFetch();
    }
  }, 180_000);
});
