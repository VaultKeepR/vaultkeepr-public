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

// D5 end-to-end on the real web path for BOTH heir kinds: an heir designated by address (registered on-chain at
// their own address, distinct from the account derived from the link secret) and an heir designated by email only
// (registered at the account derived from the secret). Chain: arm through the real armWebLegacy client and envelope
// route, add an entry and resync through the real web writer and upload route (managed pointer), claim on-chain
// (calldata checked, only a registered beneficiary can claim), open the bundle with the claim secret and the
// registered address, resolve the latest synced CID through the D4 opaque key derived from the secret alone, then
// open the new payload and read the entry added after arming.
//
// The account-abstraction layer is stubbed (like the smart account stub used by the D3/D4 e2e tests): the derived
// claim account is the owner account address, so the tests stay offline and deterministic. Everything else is real.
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

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-d5-"));
const IPFS_ORIGIN = "http://127.0.0.1:9";
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.IPFS_API_URL = IPFS_ORIGIN;

let chainClaimed = false;
let chainClaimedBy = "0x0000000000000000000000000000000000000000";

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
    chainClaimed,
    chainClaimedBy,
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
import { POST as latestPost } from "../latest/route";
import { armWebLegacy } from "@/lib/legacyArmClient";
import * as legacyPart from "@/lib/legacyPart";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";
import { buildSyncPayload } from "@/lib/vault-web/syncPayload";
import { createVaultWithPassword } from "@/lib/vault-web/cryptoOrchestration";

const PASSWORD = "Synthetic-D5-Master-Password-1";
const CID_INITIAL = "bafybeiamawvhyhd64kklpgyt4krmh6o7fjfy4mvvuwbbkbtiymb5nore4q";
const CID_LATER = "bafybeiey7dhtfc4strr6xx4ughwc44avkzwvvjcexvs7o3zeqlu66awuei";
const USER_OP_HASH = ("0x" + "1".repeat(64)) as `0x${string}`;
const TX_HASH = ("0x" + "2".repeat(64)) as `0x${string}`;

const payloads = new Map<string, string>();
const uploadQueue: Array<{ cid: string; payload: string }> = [];

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.IPFS_API_URL;
});

beforeEach(() => {
  payloads.clear();
  uploadQueue.length = 0;
  chainClaimed = false;
  chainClaimedBy = "0x0000000000000000000000000000000000000000";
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

interface LegacyState {
  owner: Address;
  claimed: boolean;
  claimedBy: Address | null;
  beneficiaries: Set<string>;
}

/** Simulates only the contract's access rule: a registered beneficiary may claim once, through the real calldata. */
function makeClaimSmartAccount(address: Address, state: LegacyState) {
  return {
    address,
    client: {
      sendUserOperation: async (params: { calls: Array<{ to: Address; data: `0x${string}`; value: bigint }> }) => {
        const call = params.calls[0];
        expect(call.to.toLowerCase()).toBe((process.env.LEGACY_CONTRACT_ADDRESS as string).toLowerCase());
        const decoded = decodeFunctionData({ abi: LEGACY_ABI, data: call.data });
        expect(decoded.functionName).toBe("claimLegacy");
        expect((decoded.args?.[0] as string).toLowerCase()).toBe(state.owner.toLowerCase());
        if (!state.beneficiaries.has(address.toLowerCase())) {
          throw new Error("Legacy: not a beneficiary");
        }
        if (state.claimed) throw new Error("Legacy: already claimed");
        state.claimed = true;
        state.claimedBy = address;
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

describe("legacy D5 (full chain for an heir by address and an heir by email)", () => {
  it("arms, resyncs, claims, opens and reads the new entry for both heir kinds", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    grantLegacyPremium(owner.address);
    const heirByAddress = privateKeyToAccount(generatePrivateKey());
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
          { label: "Heir by address", address: heirByAddress.address },
          { label: "Heir by email", email: "heir@example.test" },
        ],
        signMessage: (message) => owner.signMessage({ message }),
        smartAccount: makeArmSmartAccount(owner),
        appUrl: "http://localhost",
      });
      expect(armed.claims).toHaveLength(2);
      const byAddress = armed.claims[0];
      const byEmail = armed.claims[1];
      expect(byAddress.designatedBy).toBe("address");
      expect(byEmail.designatedBy).toBe("email");
      expect(byAddress.address.toLowerCase()).toBe(heirByAddress.address.toLowerCase());
      expect(byEmail.address.toLowerCase()).not.toBe(heirByAddress.address.toLowerCase());

      // Both links carry the beneficiary address registered on-chain (own address vs derived account).
      const linkByAddress = parseClaimLink(byAddress.claimUrl as string) as LegacyClaimLink;
      const linkByEmail = parseClaimLink(byEmail.claimUrl as string) as LegacyClaimLink;
      expect(linkByAddress.beneficiaryAddress?.toLowerCase()).toBe(heirByAddress.address.toLowerCase());
      expect(linkByEmail.beneficiaryAddress?.toLowerCase()).toBe(byEmail.address.toLowerCase());
      // The derived account for the email heir is exactly the explicit derivation, not the address heir's address.
      const derivedByEmail = privateKeyToAccount(deriveClaimPrivateKey(byEmail.secret) as `0x${string}`);
      expect(derivedByEmail.address.toLowerCase()).toBe(byEmail.address.toLowerCase());

      // Entry added after arming, then a real web resync through the real upload route (managed pointer write).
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

      const derivedByAddress = privateKeyToAccount(deriveClaimPrivateKey(byAddress.secret) as `0x${string}`);
      expect(derivedByAddress.address.toLowerCase()).not.toBe(heirByAddress.address.toLowerCase());
      const refusalState: LegacyState = {
        owner: owner.address,
        claimed: false,
        claimedBy: null,
        beneficiaries: new Set(armed.claims.map((c) => c.address.toLowerCase())),
      };

      // The claim account derived from a link secret cannot claim an address-designated heir's part: the page
      // hides the one-click claim for that case and the registered beneficiary claims from their own address.
      await expect(
        claimLegacyOnChain(makeClaimSmartAccount(derivedByAddress.address as Address, refusalState), owner.address, {
          strict: true,
        }),
      ).rejects.toThrow("legacyErrorActivation");

      const cases = [
        { kind: "address" as const, claim: byAddress, claimAccount: heirByAddress.address as Address },
        { kind: "email" as const, claim: byEmail, claimAccount: byEmail.address as Address },
      ];

      for (const { kind, claim, claimAccount } of cases) {
        // Claim on-chain from the registered beneficiary account, with the real claimLegacyOnChain calldata.
        const claimState: LegacyState = {
          owner: owner.address,
          claimed: false,
          claimedBy: null,
          beneficiaries: new Set(armed.claims.map((c) => c.address.toLowerCase())),
        };
        const txHash = await claimLegacyOnChain(
          makeClaimSmartAccount(claimAccount, claimState),
          owner.address,
          { strict: true },
        );
        expect(txHash).toBe(TX_HASH);
        expect(claimState.claimed).toBe(true);
        expect(claimState.claimedBy?.toLowerCase()).toBe(claimAccount.toLowerCase());
        // Mirror the recorded claim in the read-only chain state used by the D6 route gate.
        chainClaimed = true;
        chainClaimedBy = claimAccount;

        // Open the legacy envelope with the claim secret and the registered beneficiary address.
        const part = await legacyPart.fetchLegacyPart({
          envelopeCid: armed.envelopeCid,
          secret: claim.secret,
          heirAddress: claim.address as Address,
        });
        expect(part.vaultCid).toBe(CID_INITIAL);
        expect(part.vaultSecretKey).toBe(created.secretKey);

        // D4 lookup key: derived from the claim secret alone, for both heir kinds.
        const key = deriveLegacyLatestKey(claim.secret);
        const latestRes = await fetch("/api/legacy/latest", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key }),
        });
        expect(latestRes.status).toBe(200);
        const latestBody = (await latestRes.json()) as { cid: string };
        expect(latestBody.cid).toBe(CID_LATER);

        const resolved = await legacyPart.resolveLatestVaultCid({
          secret: claim.secret,
          snapshotCid: part.vaultCid,
        });
        expect(resolved).toEqual({ cid: CID_LATER, source: "latest", stale: false });

        // Open the latest synced payload (the page handler delegates to these exact calls) and read the new entry.
        const opened: Vault = await legacyPart.openLegacyVaultPayload(part, await fetchRaw(resolved.cid));
        expect(opened.entries).toHaveLength(2);
        expect(opened.entries[0]?.username).toBe("ada");
        expect(opened.entries[1]?.username).toBe("ada.bank");
        expect(opened.entries[1]?.password).toBe("Synthetic-Entry-Later");
        expect(kind).toBe(claim.designatedBy);
      }
      expect(deriveLegacyLatestKey(byAddress.secret)).not.toBe(deriveLegacyLatestKey(byEmail.secret));
    } finally {
      restoreFetch();
    }
  }, 180_000);
});
