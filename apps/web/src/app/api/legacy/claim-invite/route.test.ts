import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

vi.mock("@/lib/legacyOwnerProof", async () => {
  const { isAddress } = await import("viem");
  return {
    authorizeLegacyOwnerAction: async ({ ownerAddress }: { ownerAddress: string }) => {
      if (!isAddress(ownerAddress)) return { ok: false, status: 400, error: "Invalid owner address" };
      return { ok: true, owner: ownerAddress.toLowerCase(), signer: ownerAddress.toLowerCase() };
    }
  };
});

const chain = vi.hoisted(() => ({ fail: false, result: null as unknown }));

vi.mock("viem", async (importOriginal) => {
  const actual = await importOriginal<typeof import("viem")>();
  return {
    ...actual,
    createPublicClient: (config: Parameters<typeof actual.createPublicClient>[0]) => {
      const client = actual.createPublicClient(config);
      return {
        ...client,
        readContract: async (...args: unknown[]) => {
          if (chain.fail) throw new Error("rpc unavailable");
          if (chain.result) return chain.result;
          return (client.readContract as (...a: unknown[]) => unknown)(...args);
        }
      };
    }
  };
});

const OWNER = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";

let POST: typeof import("./route").POST;
let GET: typeof import("./route").GET;
let store: typeof import("../emails/store");
let inviteTokens: typeof import("../invite-token/store");

let ipSeq = 0;

function nextIp(): string {
  ipSeq += 1;
  return `198.51.100.${(ipSeq % 250) + 1}`;
}

function postRequest(body: unknown): NextRequest {
  return new NextRequest("https://app.test/api/legacy/claim-invite", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
    body: JSON.stringify(body)
  });
}

function getRequest(query: string): NextRequest {
  return new NextRequest(`https://app.test/api/legacy/claim-invite?${query}`, {
    headers: { "x-forwarded-for": nextIp() }
  });
}

beforeAll(async () => {
  // Chaque requête de test porte une IP distincte : sans proxy déclaré,
  // getClientIp renverrait "unknown" et le budget de 10 req/min masquerait les cas testés.
  process.env.TRUSTED_PROXY_IPS = "198.51.100.1";
  process.env.VAULT_CID_STORE_DIR = mkdtempSync(join(tmpdir(), "legacy-claim-invite-"));
  store = await import("../emails/store");
  inviteTokens = await import("../invite-token/store");
  ({ POST, GET } = await import("./route"));
});

beforeEach(() => {
  chain.fail = false;
  chain.result = null;
});

describe("POST /api/legacy/claim-invite: la promesse devient vraie", () => {
  it("enregistre l'adresse pour la notification de réclamation", async () => {
    const res = await POST(postRequest({ ownerAddress: OWNER, email: "Heir@Example.org", locale: "en" }));
    expect(res.status).toBe(200);

    const body = (await res.json()) as { ok: boolean; notifyOnClaimReady: boolean; message: string };
    expect(body.ok).toBe(true);
    expect(body.notifyOnClaimReady).toBe(true);
    // check-expiry lit cette même liste pour envoyer claim_ready.
    expect(store.getNotificationEmails(OWNER)).toEqual(["heir@example.org"]);
  });

  it("annonce exactement ce qui se passe, sans portefeuille ni lien privé, en FR et en EN", async () => {
    const fr = (await (await POST(postRequest({ ownerAddress: OTHER, email: "fr@example.org", locale: "fr" }))).json()) as {
      message: string;
    };
    const en = (await (await POST(postRequest({ ownerAddress: OTHER, email: "en@example.org", locale: "en" }))).json()) as {
      message: string;
    };

    expect(fr.message).toContain("réclamable");
    expect(en.message).toContain("claimable");
    // La copie dit noir sur blanc qu'aucun lien privé ne part par email.
    expect(fr.message).toContain("aucun lien privé ne vous sera envoyé par email");
    expect(en.message).toContain("no private link will be sent to you by email");
    for (const message of [fr.message, en.message]) {
      expect(message).not.toMatch(/wallet|portefeuille|smart account/i);
      expect(message).not.toMatch(/le lien privé vous sera|the private link will be sent/i);
    }
  });

  it("refuse une adresse absente, vide ou invalide, et n'enregistre rien", async () => {
    for (const email of [undefined, "", "   ", "not-an-email", "a@b", "a b@example.org", "x".repeat(250) + "@e.org"]) {
      const res = await POST(postRequest({ ownerAddress: OWNER, email, locale: "en" }));
      expect(res.status).toBe(400);
    }
    expect(store.getNotificationEmails(OWNER)).toEqual(["heir@example.org"]);
  });

  it("refuse un propriétaire invalide", async () => {
    const res = await POST(postRequest({ ownerAddress: "0x1234", email: "heir@example.org" }));
    expect(res.status).toBe(400);
  });

  it("ne relaie jamais un lien privé fourni par le client et ne le renvoie pas", async () => {
    const secret = "SECRET-CLAIM-KEY-0123456789";
    const res = await POST(
      postRequest({
        ownerAddress: OWNER,
        email: "heir2@example.org",
        claimLink: `https://app.test/legacy/claim#${secret}`
      })
    );
    const raw = JSON.stringify(await res.json());
    expect(raw).not.toContain(secret);
    expect(raw).not.toMatch(/claimLink|claim-link|lien privé/i);
  });
});

describe("GET /api/legacy/claim-invite: aucun jeton d'invitation dans l'URL", () => {
  it("ne résout plus un jeton d'invitation passé en query string", async () => {
    const token = inviteTokens.issueInviteToken(OWNER);
    process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
    const res = await GET(getRequest(`token=${encodeURIComponent(token)}`));
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: "Invalid owner address" });
  });

  it("refuse un propriétaire invalide", async () => {
    const res = await GET(getRequest("owner=not-an-address"));
    expect(res.status).toBe(400);
  });

  it("rend le statut lu sur la chaîne quand la lecture aboutit", async () => {
    process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
    chain.result = ["cid", BigInt(0), BigInt(0), BigInt(0), BigInt(0), true, false, "0x0000000000000000000000000000000000000000", BigInt(1)];
    const res = await GET(getRequest(`owner=${OWNER}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ active: true, claimed: false });
  });

  it("ne prétend ni actif ni inactif quand la lecture on-chain échoue", async () => {
    process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x3333333333333333333333333333333333333333";
    chain.fail = true;
    const res = await GET(getRequest(`owner=${OWNER}`));
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ unavailable: true });
  });
});
