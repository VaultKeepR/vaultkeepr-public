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
import { decodeFunctionData } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { addEntry, type Vault } from "@vaultkeepr/core";
import {
  LEGACY_ABI,
  claimLegacyOnChain,
  deriveClaimPrivateKey,
  deriveLegacyLatestKey,
  parseClaimLink,
  type LegacyClaimLink,
} from "@vaultkeepr/legacy";
import type { Address } from "viem";

// D6 regression on the real path. The owner decision is "block before claim": an heir holding the link must not be
// able to read the vault (envelope/snapshot or latest pointer) while the on-chain legacy is not claimed for that
// heir. On base 18433783 both GET /api/legacy/envelope and POST /api/legacy/latest serve the unreclaimed heir, and
// the link alone decrypts the vault. After the fix the server checks the on-chain claim (claimed + claimedBy must
// match the beneficiary linked to the request key) and refuses without leaking anything; after a valid claim the
// claimant still resolves the latest CID and opens the entry added after arming.
vi.mock("@vaultkeepr/smart-account", () => ({
  computeSmartAccountAddress: async (ownerAccount: { address: string }) => ownerAccount.address,
  createVaultSmartAccount: async ({ ownerAccount }: { ownerAccount: { address: string } }) => ({
    address: ownerAccount.address,
    client: {
      sendUserOperation: async () => ("0x" + "1".repeat(64)) as `0x${string}`,
      waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: ("0x" + "2".repeat(64)) as `0x${string}` } }),
    },
  }),
}));

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-d6-"));
const IPFS_ORIGIN = "http://127.0.0.1:9";
const CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = CONTRACT_ADDRESS;
process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = CONTRACT_ADDRESS;
process.env.IPFS_API_URL = IPFS_ORIGIN;

interface ChainLegacy {
  envelopeCid: string;
  claimed: boolean;
  claimedBy: string;
  beneficiaries: Set<string>;
}

const chains = new Map<string, ChainLegacy>();

async function readContract(args: { functionName: string; args?: readonly unknown[] }) {
  if (args.functionName === "getLegacy") {
    const owner = String(args.args?.[0] ?? "").toLowerCase();
    const state = chains.get(owner);
    const day = BigInt(86400);
    const now = BigInt(Math.floor(Date.now() / 1000));
    const lastHeartbeat = now - BigInt(40) * day;
    if (!state) {
      return ["", BigInt(0), BigInt(0), BigInt(0), BigInt(0), false, false, "0x0000000000000000000000000000000000000000", BigInt(0)];
    }
    return [
      state.envelopeCid,
      BigInt(30) * day,
      BigInt(7) * day,
      lastHeartbeat,
      lastHeartbeat,
      true,
      state.claimed,
      state.claimedBy,
      BigInt(state.beneficiaries.size),
    ];
  }
  if (args.functionName === "isBeneficiary") {
    const owner = String(args.args?.[0] ?? "").toLowerCase();
    const candidate = String(args.args?.[1] ?? "").toLowerCase();
    return chains.get(owner)?.beneficiaries.has(candidate) ?? false;
  }
  throw new Error(`unexpected readContract ${args.functionName}`);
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
import { POST as latestPost } from "../latest/route";
import { armWebLegacy } from "@/lib/legacyArmClient";
import * as legacyPart from "@/lib/legacyPart";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";
import { buildSyncPayload } from "@/lib/vault-web/syncPayload";
import { createVaultWithPassword } from "@/lib/vault-web/cryptoOrchestration";

const PASSWORD = "Synthetic-D6-Master-Password-1";
const USER_OP_HASH = ("0x" + "1".repeat(64)) as `0x${string}`;
const TX_HASH = ("0x" + "2".repeat(64)) as `0x${string}`;

const payloads = new Map<string, string>();
const uploadQueue: Array<{ cid: string; payload: string }> = [];

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  delete process.env.IPFS_API_URL;
});

beforeEach(() => {
  payloads.clear();
  uploadQueue.length = 0;
  chains.clear();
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
    if (url.pathname === "/api/ipfs/upload") return uploadPost(request);
    if (url.pathname === "/api/legacy/latest") return latestPost(request);
    if (url.pathname === "/api/storage/get") {
      const { GET: storageGet } = await import("@/app/api/storage/get/route");
      return storageGet(request);
    }
    throw new Error(`unexpected request ${method} ${raw}`);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function makeArmSmartAccount(owner: ReturnType<typeof privateKeyToAccount>) {
  return {
    address: owner.address,
    client: {
      sendUserOperation: async () => USER_OP_HASH,
      waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
    },
  };
}

/** Simulates the contract's claim rule (registered beneficiary, once) through the real claimLegacy calldata. */
function makeClaimSmartAccount(address: Address, legacy: ChainLegacy) {
  return {
    address,
    client: {
      sendUserOperation: async (params: { calls: Array<{ to: Address; data: `0x${string}`; value: bigint }> }) => {
        const call = params.calls[0];
        expect(call.to.toLowerCase()).toBe(CONTRACT_ADDRESS.toLowerCase());
        const decoded = decodeFunctionData({ abi: LEGACY_ABI, data: call.data });
        expect(decoded.functionName).toBe("claimLegacy");
        if (!legacy.beneficiaries.has(address.toLowerCase())) throw new Error("Legacy: not a beneficiary");
        if (legacy.claimed) throw new Error("Legacy: already claimed");
        legacy.claimed = true;
        legacy.claimedBy = address;
        return USER_OP_HASH;
      },
      waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
    },
  };
}

async function signUpload(owner: ReturnType<typeof privateKeyToAccount>) {
  const message = formatProofMessage(owner.address, "upload", Date.now());
  return { signature: await owner.signMessage({ message }), message };
}

async function fetchRaw(cid: string): Promise<string> {
  const res = await fetch(`/api/storage/get?id=${encodeURIComponent(cid)}`);
  expect(res.status).toBe(200);
  return res.text();
}

let cidCounter = 0;
const CID_INITIAL_PREFIX = "bafybeieoqcf2kw4txmkjum5itiwmtv6h4vsi7gw7nefgav5joua4lxaf";
const CID_LATER_PREFIX = "bafybeifk6rwyo4dkr4pt3hsychvww6kwey2i2o373wct3oac6ysrjxk7";
const CID_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
const CID_ZERO_TAIL = "aeimquy4";

function syntheticCid(prefix: string, n: number): string {
  return prefix + CID_ALPHABET[n % 32] + CID_ZERO_TAIL[Math.floor(n / 32) % 8];
}

interface ArmedFixture {
  owner: ReturnType<typeof privateKeyToAccount>;
  created: Awaited<ReturnType<typeof createVaultWithPassword>>;
  armed: Awaited<ReturnType<typeof armWebLegacy>>;
  legacy: ChainLegacy;
  cidInitial: string;
  cidLater: string;
}

async function armAndResync(input: {
  beneficiaries: Array<{ label: string; address?: Address; email?: string }>;
}): Promise<ArmedFixture> {
  const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
  const created = await createVaultWithPassword(PASSWORD);
  const vault: Vault = addEntry({ ...created.vault, secretKey: created.secretKey }, {
    url: "https://example.test",
    title: "Compte initial",
    username: "ada",
    password: "Synthetic-Entry-Initial",
  });
  const first = await buildSyncPayload(PASSWORD, vault);
  cidCounter += 1;
  const cidInitial = syntheticCid(CID_INITIAL_PREFIX, cidCounter);
  const cidLater = syntheticCid(CID_LATER_PREFIX, cidCounter);
  payloads.set(cidInitial, first.payloadStr);

  const armed = await armWebLegacy({
    ownerAddress: owner.address,
    walletAddress: owner.address,
    masterKeyHex: `0x${Buffer.from(created.masterKey).toString("hex")}`,
    vaultSecretKeyHex: created.secretKey,
    vaultCid: cidInitial,
    delayDays: 30,
    gracePeriodDays: 7,
    beneficiaries: input.beneficiaries,
    signMessage: (message) => owner.signMessage({ message }),
    smartAccount: makeArmSmartAccount(owner),
    appUrl: "http://localhost",
  });

  const legacy: ChainLegacy = {
    envelopeCid: armed.envelopeCid,
    claimed: false,
    claimedBy: "0x0000000000000000000000000000000000000000",
    beneficiaries: new Set(armed.claims.map((claim) => claim.address.toLowerCase())),
  };
  chains.set(owner.address.toLowerCase(), legacy);

  // Entry added after arming, then a real web resync through the real upload route (managed pointer write).
  const edited = addEntry(vault, {
    url: "https://bank.example.test",
    title: "Compte ajoute apres armement",
    username: "ada.bank",
    password: "Synthetic-Entry-Later",
  });
  const second = await buildSyncPayload(PASSWORD, edited);
  uploadQueue.push({ cid: cidLater, payload: second.payloadStr });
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
  expect(uploadBody).toEqual(expect.objectContaining({ cid: cidLater, pointerWritten: true }));

  return { owner, created, armed, legacy, cidInitial, cidLater };
}

function linkOf(claim: { claimUrl: string | null }): LegacyClaimLink {
  return parseClaimLink(claim.claimUrl as string) as LegacyClaimLink;
}

describe("legacy D6 (block every pre-claim read path, release after on-chain claim)", () => {
  it("blocks the envelope/snapshot for every unreclaimed heir link of a multi-beneficiary legacy", async () => {
    const heirByAddress = privateKeyToAccount(generatePrivateKey());
    const restoreFetch = installFetchAdapter();
    try {
      const fixture = await armAndResync({
        beneficiaries: [
          { label: "Heir by address", address: heirByAddress.address },
          { label: "Heir by email", email: "heir@example.test" },
        ],
      });
      expect(fixture.armed.claims).toHaveLength(2);

      for (const claim of fixture.armed.claims) {
        const link = linkOf(claim);
        const key = deriveLegacyLatestKey(claim.secret);
        const envelopeRes = await fetch(`/api/legacy/envelope?cid=${encodeURIComponent(fixture.armed.envelopeCid)}`, {
          headers: { "x-legacy-key": key },
        });
        expect(envelopeRes.status).toBe(403);
        const envelopeBody = (await envelopeRes.json()) as { bundle?: unknown };
        expect(envelopeBody.bundle).toBeUndefined();

        await expect(
          legacyPart.fetchLegacyPart({
            envelopeCid: fixture.armed.envelopeCid,
            secret: link.secret,
            heirAddress: link.beneficiaryAddress as Address,
          }),
        ).rejects.toThrow();
      }
    } finally {
      restoreFetch();
    }
  }, 180_000);

  it("blocks the latest pointer for every unreclaimed heir link and never returns a CID", async () => {
    const heir1 = privateKeyToAccount(generatePrivateKey());
    const heir2 = privateKeyToAccount(generatePrivateKey());
    const restoreFetch = installFetchAdapter();
    try {
      const fixture = await armAndResync({
        beneficiaries: [
          { label: "Heir 1", address: heir1.address },
          { label: "Heir 2", address: heir2.address },
          { label: "Heir 3", email: "heir3@example.test" },
        ],
      });
      expect(fixture.armed.claims).toHaveLength(3);

      for (const claim of fixture.armed.claims) {
        const key = deriveLegacyLatestKey(claim.secret);
        const latestRes = await fetch("/api/legacy/latest", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key }),
        });
        expect(latestRes.status).toBe(403);
        const latestBody = (await latestRes.json()) as { cid?: string };
        expect(latestBody.cid).toBeUndefined();
      }
    } finally {
      restoreFetch();
    }
  }, 180_000);

  it("releases the latest synced vault after a valid claim for an address heir and an email heir", async () => {
    const heirByAddress = privateKeyToAccount(generatePrivateKey());
    const cases: Array<{
      kind: "address" | "email";
      beneficiary: { label: string; address?: Address; email?: string };
      claimAccount?: Address;
    }> = [
      { kind: "address", beneficiary: { label: "Heir by address", address: heirByAddress.address }, claimAccount: heirByAddress.address },
      { kind: "email", beneficiary: { label: "Heir by email", email: "heir@example.test" } },
    ];
    const restoreFetch = installFetchAdapter();
    try {
      for (const item of cases) {
        const fixture = await armAndResync({ beneficiaries: [item.beneficiary] });
        expect(fixture.armed.claims).toHaveLength(1);
        const claim = fixture.armed.claims[0];
        expect(claim.designatedBy).toBe(item.kind);
        const link = linkOf(claim);
        expect(link.beneficiaryAddress?.toLowerCase()).toBe(claim.address.toLowerCase());

        let claimAccount = item.claimAccount;
        if (!claimAccount) {
          const derived = privateKeyToAccount(deriveClaimPrivateKey(claim.secret) as `0x${string}`);
          expect(derived.address.toLowerCase()).toBe(claim.address.toLowerCase());
          claimAccount = derived.address as Address;
        }

        // Valid on-chain claim from the registered beneficiary account, through the real calldata.
        expect(fixture.legacy.claimed).toBe(false);
        const txHash = await claimLegacyOnChain(
          makeClaimSmartAccount(claimAccount, fixture.legacy),
          fixture.owner.address,
          { strict: true },
        );
        expect(txHash).toBe(TX_HASH);
        expect(fixture.legacy.claimed).toBe(true);
        expect(fixture.legacy.claimedBy.toLowerCase()).toBe(claimAccount.toLowerCase());

        const part = await legacyPart.fetchLegacyPart({
          envelopeCid: fixture.armed.envelopeCid,
          secret: link.secret,
          heirAddress: claim.address as Address,
        });
        expect(part.vaultCid).toBe(fixture.cidInitial);
        expect(part.vaultSecretKey).toBe(fixture.created.secretKey);

        const key = deriveLegacyLatestKey(claim.secret);
        const latestRes = await fetch("/api/legacy/latest", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key }),
        });
        expect(latestRes.status).toBe(200);
        const latestBody = (await latestRes.json()) as { cid: string };
        expect(latestBody.cid).toBe(fixture.cidLater);

        const resolved = await legacyPart.resolveLatestVaultCid({
          secret: link.secret,
          snapshotCid: part.vaultCid,
        });
        expect(resolved).toEqual({ cid: fixture.cidLater, source: "latest", stale: false });
        const opened = await legacyPart.openLegacyVaultPayload(part, await fetchRaw(resolved.cid));
        expect(opened.entries).toHaveLength(2);
        expect(opened.entries[1]?.username).toBe("ada.bank");
        expect(opened.entries[1]?.password).toBe("Synthetic-Entry-Later");
      }
    } finally {
      restoreFetch();
    }
  }, 240_000);

  it("does not release the envelope or latest pointer to an unclaimed co-heir after another heir claimed", async () => {
    const heir1 = privateKeyToAccount(generatePrivateKey());
    const heir2 = privateKeyToAccount(generatePrivateKey());
    const restoreFetch = installFetchAdapter();
    try {
      const fixture = await armAndResync({
        beneficiaries: [
          { label: "Heir 1", address: heir1.address },
          { label: "Heir 2", address: heir2.address },
        ],
      });
      const claim1 = fixture.armed.claims[0];
      const claim2 = fixture.armed.claims[1];
      await claimLegacyOnChain(makeClaimSmartAccount(heir1.address, fixture.legacy), fixture.owner.address, {
        strict: true,
      });
      expect(fixture.legacy.claimedBy.toLowerCase()).toBe(heir1.address.toLowerCase());

      // Heir 2 never claimed: both routes must refuse and leak nothing.
      const key2 = deriveLegacyLatestKey(claim2.secret);
      const envelopeRes = await fetch(`/api/legacy/envelope?cid=${encodeURIComponent(fixture.armed.envelopeCid)}`, {
        headers: { "x-legacy-key": key2 },
      });
      expect(envelopeRes.status).toBe(403);
      expect(((await envelopeRes.json()) as { bundle?: unknown }).bundle).toBeUndefined();

      const latestRes = await fetch("/api/legacy/latest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: key2 }),
      });
      expect(latestRes.status).toBe(403);
      expect(((await latestRes.json()) as { cid?: string }).cid).toBeUndefined();

      await expect(
        legacyPart.fetchLegacyPart({
          envelopeCid: fixture.armed.envelopeCid,
          secret: claim2.secret,
          heirAddress: claim2.address as Address,
        }),
      ).rejects.toThrow();

      // The claimant still reads its own part after the same claim.
      const key1 = deriveLegacyLatestKey(claim1.secret);
      const okRes = await fetch("/api/legacy/latest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: key1 }),
      });
      expect(okRes.status).toBe(200);
    } finally {
      restoreFetch();
    }
  }, 180_000);
});
