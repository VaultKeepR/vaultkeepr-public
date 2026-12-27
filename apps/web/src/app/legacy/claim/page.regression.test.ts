// @vitest-environment jsdom
vi.mock("@/app/api/premium/checkPremium", () => ({
  getWalletTier: () => "premium",
  isWalletPremium: () => true,
  isAnyWalletPremium: () => true,
}));
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { bytesToHex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { addEntry } from "@vaultkeepr/core";

// Regression on the real heir page: the React component from ./page is mounted in jsdom, its own "Open my part"
// handler calls the real fetchLegacyPart, which reads the real GET /api/legacy/envelope route and decrypts the
// real bundle produced by armWebLegacy through the real POST route. The bundle is indexed by the beneficiary
// address registered on-chain: an heir designated by email only is registered at the account derived from the
// link secret, while an heir designated by address keeps their own address on-chain, distinct from that derived
// account. On base d6b99ac4 handleOpen passed the derived address for both, so the address-designated heir got
// "No envelope found for beneficiary ..." and the page showed "Your part could not be opened".
const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-d5-page-"));
const IPFS_ORIGIN = "http://127.0.0.1:9";
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.IPFS_API_URL = IPFS_ORIGIN;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PASSWORD = "Synthetic-D5-Master-Password-1";
const CID_INITIAL = "bafybeigfath7wh45wmbpfamnxw23psheza4rimtdvnad44lyv7akzbwyse";
const USER_OP_HASH = ("0x" + "1".repeat(64)) as `0x${string}`;
const TX_HASH = ("0x" + "2".repeat(64)) as `0x${string}`;

const payloads = new Map<string, string>();
const onChain = {
  envelopeCid: "",
  beneficiaries: new Set<string>(),
  claimed: false,
  claimedBy: "0x0000000000000000000000000000000000000000",
};

async function readContract(args: { functionName: string; args?: readonly unknown[] }) {
  if (args.functionName === "getLegacy") {
    const day = BigInt(86400);
    const now = BigInt(Math.floor(Date.now() / 1000));
    const lastHeartbeat = now - BigInt(40) * day;
    return [
      onChain.envelopeCid,
      BigInt(30) * day,
      BigInt(7) * day,
      lastHeartbeat,
      lastHeartbeat,
      true,
      onChain.claimed,
      onChain.claimedBy,
      BigInt(onChain.beneficiaries.size),
    ];
  }
  if (args.functionName === "isBeneficiary") {
    const candidate = String(args.args?.[1] ?? "").toLowerCase();
    return onChain.beneficiaries.has(candidate);
  }
  throw new Error(`unexpected readContract ${args.functionName}`);
}

vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: (options?: Parameters<typeof actual.createPublicClient>[0]) => {
      const client = actual.createPublicClient(options as Parameters<typeof actual.createPublicClient>[0]);
      return new Proxy(client as unknown as Record<PropertyKey, unknown>, {
        get(target, prop, receiver) {
          if (prop === "verifyMessage") return (a: unknown) => actual.verifyMessage(a as never);
          if (prop === "readContract") return (a: never) => readContract(a);
          return Reflect.get(target, prop, receiver);
        },
      });
    },
  };
});

// The account-abstraction layer is not under test: the derived claim account only has to be deterministic and
// distinct from an address-designated heir's own address. The real computeSmartAccountAddress queries the EntryPoint
// over RPC on Base, which these offline tests must not do.
vi.mock("@vaultkeepr/smart-account", () => ({
  computeSmartAccountAddress: async (ownerAccount: { address: string }) => ownerAccount.address,
  createVaultSmartAccount: async ({ ownerAccount }: { ownerAccount: { address: string } }) => ({
    address: ownerAccount.address,
    client: {
      sendUserOperation: async () => USER_OP_HASH,
      waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
    },
  }),
}));

import { GET as envelopeGet, POST as envelopePost } from "@/app/api/legacy/envelope/route";
import { GET as claimInfoGet } from "@/app/api/legacy/claim-info/route";
import { POST as latestPost } from "@/app/api/legacy/latest/route";
import { armWebLegacy } from "@/lib/legacyArmClient";
import { buildSyncPayload } from "@/lib/vault-web/syncPayload";
import { createVaultWithPassword } from "@/lib/vault-web/cryptoOrchestration";
import { claimPublicKey, createEnvelopeBundle, generateClaimLink, generateClaimSecret } from "@vaultkeepr/legacy";
import { formatProofMessage } from "@/lib/proofMessage";
import { grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";
import LegacyClaimPage from "./page";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root) {
    act(() => root?.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
});

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  delete process.env.IPFS_API_URL;
});

beforeEach(() => {
  payloads.clear();
  onChain.envelopeCid = "";
  onChain.beneficiaries = new Set<string>();
  onChain.claimed = false;
  onChain.claimedBy = "0x0000000000000000000000000000000000000000";
});

function installFetchAdapter(): () => void {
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
    const request = new NextRequest(url.toString(), {
      method,
      headers: init?.headers,
      body: method === "POST" ? (init?.body as string) : undefined,
    });
    if (url.pathname === "/api/legacy/envelope") {
      return method === "POST" ? envelopePost(request) : envelopeGet(request);
    }
    if (url.pathname === "/api/legacy/claim-info") return claimInfoGet(request);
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

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
}

async function waitFor(predicate: () => boolean, label: string, timeoutMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await flush();
  }
  throw new Error(`timeout waiting for ${label}`);
}

async function mountPage(claimUrl: string): Promise<HTMLDivElement> {
  window.history.replaceState({}, "", `/legacy/claim#${claimUrl.split("#")[1]}`);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  const current = container;
  await act(async () => {
    root?.render(React.createElement(LegacyClaimPage));
    await Promise.resolve();
  });
  return current;
}

async function armAndOpen(input: {
  label: string;
  beneficiary: { email: string } | { address: string };
}): Promise<void> {
  const owner = privateKeyToAccount(generatePrivateKey());
  grantLegacyPremium(owner.address);
  const created = await createVaultWithPassword(PASSWORD);
  const vault = addEntry({ ...created.vault, secretKey: created.secretKey }, {
    url: "https://example.test",
    title: "Compte initial",
    username: "ada",
    password: "Synthetic-Entry-Initial",
  });
  const initial = await buildSyncPayload(PASSWORD, vault);
  payloads.set(CID_INITIAL, initial.payloadStr);

  const restoreFetch = installFetchAdapter();
  try {
    const armed = await armWebLegacy({
      ownerAddress: owner.address,
      walletAddress: owner.address,
      masterKeyHex: bytesToHex(created.masterKey),
      vaultSecretKeyHex: created.secretKey,
      vaultCid: CID_INITIAL,
      delayDays: 30,
      gracePeriodDays: 7,
      beneficiaries: [{ label: input.label, ...input.beneficiary } as never],
      signMessage: (message) => owner.signMessage({ message }),
      smartAccount: {
        address: owner.address,
        client: {
          sendUserOperation: async () => USER_OP_HASH,
          waitForUserOperationReceipt: async () => ({ receipt: { transactionHash: TX_HASH } }),
        },
      },
      appUrl: "http://localhost",
    });
    const claim = armed.claims[0];
    onChain.envelopeCid = armed.envelopeCid;
    onChain.beneficiaries = new Set([claim.address.toLowerCase()]);
    expect(claim.claimUrl).toBeTruthy();
    expect(claim.designatedBy).toBe("address" in input.beneficiary ? "address" : "email");
    // D6: the page only offers opening once the on-chain legacy is claimed for this beneficiary.
    onChain.claimed = true;
    onChain.claimedBy = claim.address;

    const view = await mountPage(claim.claimUrl as string);
    await waitFor(
      () => view.querySelector('[data-testid="legacy-claim-open"]') !== null,
      "the open button after claim-info",
    );
    const button = view.querySelector('[data-testid="legacy-claim-open"]') as HTMLButtonElement;
    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await waitFor(
      () =>
        view.querySelector('[data-testid="legacy-claim-error"]') !== null ||
        (view.textContent ?? "").includes("Your part is open"),
      "the opened vault or an error",
    );
    const failure = view.querySelector('[data-testid="legacy-claim-error"]');
    expect(failure?.textContent ?? null).toBeNull();
    expect(view.textContent).toContain("Your part is open");
    expect(view.querySelector('[data-testid="legacy-link-notice"]')?.textContent).toContain(
      "The heir link gives access to the vault: only give it to someone you trust.",
    );
    expect(view.querySelector('[data-testid="legacy-link-notice"]')?.textContent).not.toMatch(/wallet|portefeuille/i);
    expect(view.textContent).toContain("Compte initial");
    expect(view.textContent).toContain("ada");
    // The page shows the beneficiary address registered on-chain, which is the one claim-info was asked for.
    const shown = `${claim.address.slice(0, 6)}…${claim.address.slice(-4)}`;
    expect(view.textContent).toContain(shown);
  } finally {
    restoreFetch();
  }
}

describe("legacy claim page opens the part with the registered beneficiary address", () => {
  it("opens the part for an heir designated by address (registered address differs from the derived account)", async () => {
    const heir = privateKeyToAccount(generatePrivateKey());
    await armAndOpen({ label: "Heir by address", beneficiary: { address: heir.address } });
  }, 60_000);

  it("opens the part for an heir designated by email only (registered address is the derived account)", async () => {
    await armAndOpen({ label: "Heir by email", beneficiary: { email: "heir@example.test" } });
  }, 60_000);
});

describe("legacy claim page shows the arm-again message for an unlinked envelope", () => {
  const originalLanguage = Object.getOwnPropertyDescriptor(navigator, "language");

  afterEach(() => {
    if (originalLanguage) Object.defineProperty(navigator, "language", originalLanguage);
    else delete (navigator as unknown as { language?: string }).language;
  });

  async function mountUnlinkedAndOpen(language: string): Promise<HTMLDivElement> {
    Object.defineProperty(navigator, "language", { value: language, configurable: true });
    const owner = privateKeyToAccount(generatePrivateKey());
  grantLegacyPremium(owner.address);
    const heir = privateKeyToAccount(generatePrivateKey());
    const secret = generateClaimSecret();
    const bundle = JSON.stringify(
      createEnvelopeBundle(
        generatePrivateKey(),
        [{ address: heir.address, publicKey: claimPublicKey(secret), label: "Heir" }],
        "0x" + "ab".repeat(32),
        CID_INITIAL,
        owner.address,
      ),
    );
    const message = formatProofMessage(owner.address, "legacy-envelope", Date.now());
    const signature = await owner.signMessage({ message });

    const restoreFetch = installFetchAdapter();
    try {
      const stored = await fetch("/api/legacy/envelope", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: owner.address, walletAddress: owner.address, bundle, signature, message }),
      });
      expect(stored.status).toBe(200);
      const { cid } = (await stored.json()) as { cid: string };
      onChain.envelopeCid = cid;
      onChain.beneficiaries = new Set([heir.address.toLowerCase()]);
      onChain.claimed = true;
      onChain.claimedBy = heir.address;
      const claimUrl = generateClaimLink("http://localhost", owner.address, secret, heir.address);
      const view = await mountPage(claimUrl);
      await waitFor(
        () => view.querySelector('[data-testid="legacy-claim-open"]') !== null,
        "the open button for an unlinked envelope",
      );
      const button = view.querySelector('[data-testid="legacy-claim-open"]') as HTMLButtonElement;
      await act(async () => {
        button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      await waitFor(
        () => view.querySelector('[data-testid="legacy-claim-error"]') !== null,
        "the arm-again error message",
      );
      return view;
    } finally {
      restoreFetch();
    }
  }

  it("shows the EN arm-again message and no opened vault", async () => {
    const view = await mountUnlinkedAndOpen("en-US");
    const error = view.querySelector('[data-testid="legacy-claim-error"]')?.textContent ?? "";
    expect(error).toContain(
      "This legacy envelope is not linked to a beneficiary, so it cannot be opened. The owner must arm inheritance again.",
    );
    expect(error).not.toMatch(/wallet|portefeuille/i);
    expect(error).not.toMatch(/[\u2014\u2013]/);
    expect(view.textContent).not.toContain("Your part is open");
  }, 60_000);

  it("shows the FR arm-again message and no opened vault", async () => {
    const view = await mountUnlinkedAndOpen("fr-FR");
    const error = view.querySelector('[data-testid="legacy-claim-error"]')?.textContent ?? "";
    expect(error).toContain(
      "Cette enveloppe d'héritage n'est pas liée à un bénéficiaire, elle ne peut donc pas être ouverte. Le propriétaire doit armer l'héritage à nouveau.",
    );
    expect(error).not.toMatch(/wallet|portefeuille/i);
    expect(error).not.toMatch(/[\u2014\u2013]/);
    expect(view.textContent).not.toContain("Votre part est ouverte");
  }, 60_000);
});
