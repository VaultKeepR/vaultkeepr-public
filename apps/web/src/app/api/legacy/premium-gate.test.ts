import { afterAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  createEnvelopeBundle,
  deriveLegacyLatestKey,
  generateClaimSecret,
  getPublicKeyFromPrivate,
} from "@vaultkeepr/legacy";
import type { Address } from "viem";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-legacy-premium-gate-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;
process.env.PREMIUM_STORE_DIR = TMP_DIR;
process.env.LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost";

const claim = vi.hoisted(() => ({ claimedBy: "0x0000000000000000000000000000000000000000" }));
vi.mock("@/lib/legacyClaimGate", () => ({
  readLegacyClaimState: async () => ({ active: true, claimed: true, claimedBy: claim.claimedBy }),
  isClaimedBy: (state: { active: boolean; claimed: boolean; claimedBy: string }, beneficiary: string | null) =>
    state.active &&
    state.claimed &&
    state.claimedBy !== "0x0000000000000000000000000000000000000000" &&
    (!beneficiary || state.claimedBy.toLowerCase() === beneficiary.toLowerCase()),
}));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async () => ({ accepted: ["heir@example.test"], rejected: [] }),
    }),
  },
}));

import { POST as envelopePost, GET as envelopeGet } from "./envelope/route";
import { POST as beneficiariesPost } from "./beneficiaries-cid/route";
import { POST as latestUpdatePost } from "./latest/update/route";
import { POST as latestReadPost } from "./latest/route";
import { POST as invitePost } from "./invite/route";
import { POST as inviteTokenPost } from "./invite-token/route";
import { POST as activatePost } from "./activate/route";
import { POST as encodeCallPost } from "./encode-call/route";
import { formatProofMessage } from "@/lib/proofMessage";
import { expireLegacyPremium, grantLegacyPremium } from "@/lib/__tests__/legacyPremiumTestUtils";

const MASTER_KEY = "0x" + "ab".repeat(32);
const VAULT_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const VAULT_CID_LATER = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzde";

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  delete process.env.VAULT_CID_STORE_DIR;
  delete process.env.PREMIUM_STORE_DIR;
  delete process.env.LEGACY_CONTRACT_ADDRESS;
  delete process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  delete process.env.NEXT_PUBLIC_APP_URL;
});

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `203.0.113.${(ipCounter % 240) + 1}`;
}

function request(url: string, method: string, body: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", "cf-connecting-ip": nextIp() },
    body: JSON.stringify(body),
  });
}

async function proof(signer: ReturnType<typeof privateKeyToAccount>, address: string, action: string) {
  const message = formatProofMessage(address, action, Date.now());
  return { signature: await signer.signMessage({ message }), message };
}

function makeBundle(ownerAddress: string, heir: ReturnType<typeof privateKeyToAccount>) {
  const heirKey = generatePrivateKey();
  return JSON.stringify(
    createEnvelopeBundle(
      generatePrivateKey(),
      [{ address: heir.address, publicKey: getPublicKeyFromPrivate(heirKey), label: "Heir" }],
      MASTER_KEY,
      VAULT_CID,
      ownerAddress as Address,
    ),
  );
}

async function storeEnvelope(
  owner: ReturnType<typeof privateKeyToAccount>,
  heir: ReturnType<typeof privateKeyToAccount>,
  latestKeys?: string[],
) {
  const bundle = makeBundle(owner.address, heir);
  const p = await proof(owner, owner.address, "legacy-envelope");
  return envelopePost(
    request("/api/legacy/envelope", "POST", {
      owner: owner.address,
      walletAddress: owner.address,
      bundle,
      ...(latestKeys ? { latestKeys } : {}),
      ...p,
    }),
  );
}

describe("legacy Premium gate: free refused, Premium accepted", () => {
  it("refuses envelope creation for a free account and accepts an active paid licence", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    expireLegacyPremium(owner.address);

    const refused = await storeEnvelope(owner, heir);
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");

    grantLegacyPremium(owner.address);
    const accepted = await storeEnvelope(owner, heir);
    expect(accepted.status).toBe(200);
  });

  it("refuses beneficiary metadata changes for a free account and accepts Premium", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    const p = await proof(owner, owner.address, "legacy-beneficiaries");
    const body = {
      owner: owner.address,
      walletAddress: owner.address,
      cid: VAULT_CID,
      ...p,
    };

    expireLegacyPremium(owner.address);
    const refused = await beneficiariesPost(request("/api/legacy/beneficiaries-cid", "POST", body));
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");

    grantLegacyPremium(owner.address);
    const accepted = await beneficiariesPost(request("/api/legacy/beneficiaries-cid", "POST", body));
    expect(accepted.status).toBe(200);
    expect(((await accepted.json()) as { cid: string }).cid).toBe(VAULT_CID);
  });

  it("refuses latest pointer updates for a free owner and accepts Premium", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    const secret = generateClaimSecret();
    grantLegacyPremium(owner.address);
    const stored = await storeEnvelope(owner, heir, [deriveLegacyLatestKey(secret)]);
    expect(stored.status).toBe(200);

    const p = await proof(owner, owner.address, "legacy-latest");
    const body = { walletAddress: owner.address, cid: VAULT_CID_LATER, ...p };

    expireLegacyPremium(owner.address);
    const refused = await latestUpdatePost(request("/api/legacy/latest/update", "POST", body));
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");

    grantLegacyPremium(owner.address);
    const accepted = await latestUpdatePost(request("/api/legacy/latest/update", "POST", body));
    expect(accepted.status).toBe(200);
    expect(((await accepted.json()) as { updated: boolean }).updated).toBe(true);
  });

  it("refuses invite emails and invite tokens for a free account and accepts Premium", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    const inviteProof = await proof(owner, owner.address, "legacy-invite");
    const inviteBody = {
      ownerAddress: owner.address,
      walletAddress: owner.address,
      beneficiary: { label: "Heir", email: "heir@example.test" },
      locale: "en",
      ...inviteProof,
    };
    const tokenProof = await proof(owner, owner.address, "legacy-invite-token");
    const tokenBody = { ownerAddress: owner.address, walletAddress: owner.address, ...tokenProof };

    expireLegacyPremium(owner.address);
    const inviteRefused = await invitePost(request("/api/legacy/invite", "POST", inviteBody));
    expect(inviteRefused.status).toBe(403);
    expect(((await inviteRefused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");
    const tokenRefused = await inviteTokenPost(request("/api/legacy/invite-token", "POST", tokenBody));
    expect(tokenRefused.status).toBe(403);
    expect(((await tokenRefused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");

    grantLegacyPremium(owner.address);
    const inviteAccepted = await invitePost(request("/api/legacy/invite", "POST", inviteBody));
    expect(inviteAccepted.status).toBe(200);
    const tokenAccepted = await inviteTokenPost(request("/api/legacy/invite-token", "POST", tokenBody));
    expect(tokenAccepted.status).toBe(200);
    expect(((await tokenAccepted.json()) as { link: string }).link).toMatch(
      /^https:\/\/vaultkeepr\.xyz\/legacy\/invite#/
    );
    const inviteLink = ((await inviteAccepted.json()) as { inviteLink: string }).inviteLink;
    expect(inviteLink).toMatch(/^https:\/\/vaultkeepr\.xyz\/legacy\/invite#/);
  });

  it("refuses activation and call encoding for a free account and accepts Premium", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    const activateProof = await proof(owner, owner.address, "legacy-activate");
    const activateBody = {
      ownerAddress: owner.address,
      walletAddress: owner.address,
      delayDays: 30,
      graceDays: 7,
      beneficiaryAddresses: [heir.address],
      envelopeCid: VAULT_CID,
      ...activateProof,
    };
    const encodeProof = await proof(owner, owner.address, "legacy-encode");
    const encodeBody = {
      walletAddress: owner.address,
      ownerAddress: owner.address,
      functionName: "updateDelay",
      args: ["30", "7"],
      ...encodeProof,
    };

    expireLegacyPremium(owner.address);
    const activateRefused = await activatePost(request("/api/legacy/activate", "POST", activateBody));
    expect(activateRefused.status).toBe(403);
    expect(((await activateRefused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");
    const encodeRefused = await encodeCallPost(request("/api/legacy/encode-call", "POST", encodeBody));
    expect(encodeRefused.status).toBe(403);
    expect(((await encodeRefused.json()) as { error: string }).error).toBe("legacyErrorPremiumRequired");

    grantLegacyPremium(owner.address);
    const activateAccepted = await activatePost(request("/api/legacy/activate", "POST", activateBody));
    expect(activateAccepted.status).toBe(200);
    const encodeAccepted = await encodeCallPost(request("/api/legacy/encode-call", "POST", encodeBody));
    expect(encodeAccepted.status).toBe(200);
    expect(((await encodeAccepted.json()) as { calldata: string }).calldata).toMatch(/^0x/);
  });

  it("lets a beneficiary claim and open the part even after the owner's Premium expires", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    const claimSecret = generateClaimSecret();
    const lookupKey = deriveLegacyLatestKey(claimSecret);
    grantLegacyPremium(owner.address);
    const stored = await storeEnvelope(owner, heir, [lookupKey]);
    expect(stored.status).toBe(200);
    const { cid } = (await stored.json()) as { cid: string };

    // The latest pointer was recorded while the owner was still Premium.
    const p = await proof(owner, owner.address, "legacy-latest");
    const seeded = await latestUpdatePost(
      request("/api/legacy/latest/update", "POST", {
        walletAddress: owner.address,
        cid: VAULT_CID_LATER,
        ...p,
      }),
    );
    expect(seeded.status).toBe(200);

    expireLegacyPremium(owner.address);
    claim.claimedBy = heir.address;

    const envelopeRes = await envelopeGet(
      new NextRequest(`http://localhost/api/legacy/envelope?cid=${encodeURIComponent(cid)}`, {
        headers: { "x-legacy-key": lookupKey, "cf-connecting-ip": nextIp() },
      }),
    );
    expect(envelopeRes.status).toBe(200);
    expect(typeof ((await envelopeRes.json()) as { bundle?: unknown }).bundle).toBe("string");

    const latestRes = await latestReadPost(
      request("/api/legacy/latest", "POST", { key: lookupKey }),
    );
    expect(latestRes.status).toBe(200);
    expect(((await latestRes.json()) as { cid: string }).cid).toBe(VAULT_CID_LATER);
  });
});
