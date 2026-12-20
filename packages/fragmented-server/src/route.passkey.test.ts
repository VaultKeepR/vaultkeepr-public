import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toHex, recoverMessageAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { autosaveDelegationVerifyMessages } from "@vaultkeepr/wallet-messages";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-frag-route-passkey-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const FILENAME = "fragmented-manifests.json";
const filePath = join(TMP_DIR, FILENAME);

let ipfsCalls = 0;
const fetchMock = vi.fn(async () => {
  ipfsCalls += 1;
  return new Response(JSON.stringify({ Hash: `bafy-passkey-${ipfsCalls}` }), { status: 200 });
});
vi.stubGlobal("fetch", fetchMock);

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

import {
  POST as defaultPOST,
  createFragmentedSetupHandler,
  type FragmentedPasskeyProof,
  type FragmentedPasskeyVerifier
} from "./route";

const PASSKEY_WALLET = `0x${"ab".repeat(20)}`;
const OTHER_WALLET = `0x${"cd".repeat(20)}`;
const BOUND_SIGNER = privateKeyToAccount(toHex(BigInt(301), { size: 32 }));
const OTHER_SIGNER = privateKeyToAccount(toHex(BigInt(302), { size: 32 }));
const EOA = privateKeyToAccount(toHex(BigInt(303), { size: 32 }));

const BINDINGS = new Map<string, string>([
  [PASSKEY_WALLET, BOUND_SIGNER.address.toLowerCase()],
  [OTHER_WALLET, OTHER_SIGNER.address.toLowerCase()]
]);

const setupMessage = (walletAddress: string) =>
  `VaultKeepR Fragmented Setup:${walletAddress.toLowerCase()}`;

const testVerifier = vi.fn<FragmentedPasskeyVerifier>(async (proof) => {
  const bound = BINDINGS.get(proof.walletAddress);
  if (!bound) return false;
  try {
    const recovered = await recoverMessageAddress({
      message: proof.message,
      signature: proof.signature as `0x${string}`
    });
    return recovered.toLowerCase() === bound;
  } catch {
    return false;
  }
});

let ipCounter = 0;
let lookupCounter = 0;
function nextLookup(): string {
  lookupCounter += 1;
  return lookupCounter.toString(16).padStart(64, "0");
}

function mkReq(body: unknown) {
  ipCounter += 1;
  return new Request("https://app.vaultkeepr.xyz/api/fragmented/setup", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "cf-connecting-ip": `10.70.0.${ipCounter}` }
  });
}

async function passkeyBody(
  signer = BOUND_SIGNER,
  over: Record<string, unknown> = {}
): Promise<Record<string, unknown>> {
  const walletAddress =
    typeof over.walletAddress === "string" ? over.walletAddress : PASSKEY_WALLET;
  const message = setupMessage(walletAddress);
  const signature = await signer.signMessage({ message });
  return {
    lookupIdHash: nextLookup(),
    encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
    encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
    threshold: 2,
    total: 3,
    walletAddress,
    authType: "passkey-ecdsa",
    signature,
    ...over
  };
}

function readStore(): string {
  return existsSync(filePath) ? readFileSync(filePath, "utf-8") : "";
}

beforeEach(() => {
  testVerifier.mockClear();
  fetchMock.mockClear();
  ipfsCalls = 0;
});

describe("fragmented setup — host-supplied passkey verifier", () => {
  it("accepts a valid passkey proof bound to the normalized identity and exact setup message", async () => {
    const handler = createFragmentedSetupHandler({ verifyPasskey: testVerifier });
    const mixedCaseWallet = `0x${PASSKEY_WALLET.slice(2).toUpperCase()}`;
    const body = await passkeyBody(BOUND_SIGNER, { walletAddress: mixedCaseWallet });

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(200);
    expect(testVerifier).toHaveBeenCalledTimes(1);
    const proof = testVerifier.mock.calls[0]?.[0] as FragmentedPasskeyProof;
    expect(proof).toEqual({
      walletAddress: PASSKEY_WALLET,
      message: setupMessage(PASSKEY_WALLET),
      signature: body.signature
    });
    const stored = JSON.parse(readStore()) as Record<string, { lookupIdHash: string }>;
    expect(stored[body.lookupIdHash as string]?.lookupIdHash).toBe(body.lookupIdHash);
  });

  it("rejects passkey-marked requests when no verifier is configured, without EOA fallback", async () => {
    const message = setupMessage(EOA.address);
    const signature = await EOA.signMessage({ message });
    const body = {
      lookupIdHash: nextLookup(),
      encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
      threshold: 2,
      total: 3,
      walletAddress: EOA.address,
      authType: "passkey-ecdsa",
      signature
    };
    const beforeStore = readStore();

    for (const post of [defaultPOST, createFragmentedSetupHandler().POST]) {
      const res = await post(mkReq(body));
      expect(res.status).toBe(403);
    }
    expect(readStore()).toBe(beforeStore);
    expect(ipfsCalls).toBe(0);
  });

  it("rejects an invalid proof without falling back", async () => {
    const handler = createFragmentedSetupHandler({ verifyPasskey: testVerifier });
    const body = await passkeyBody(BOUND_SIGNER, { signature: "0xdeadbeef" });
    const beforeStore = readStore();

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(testVerifier).toHaveBeenCalledTimes(1);
    expect(readStore()).toBe(beforeStore);
    expect(ipfsCalls).toBe(0);
  });

  it("rejects a proof signed for a different setup message", async () => {
    const handler = createFragmentedSetupHandler({ verifyPasskey: testVerifier });
    const wrongMessageSignature = await BOUND_SIGNER.signMessage({
      message: "VaultKeepR Fragmented Setup:0x0000000000000000000000000000000000000000"
    });
    const body = await passkeyBody(BOUND_SIGNER, { signature: wrongMessageSignature });
    const beforeStore = readStore();

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(testVerifier).toHaveBeenCalledTimes(1);
    expect(readStore()).toBe(beforeStore);
    expect(ipfsCalls).toBe(0);
  });

  it("rejects a proof whose signer does not match the host binding", async () => {
    const handler = createFragmentedSetupHandler({ verifyPasskey: testVerifier });
    const body = await passkeyBody(OTHER_SIGNER);
    const beforeStore = readStore();

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(testVerifier).toHaveBeenCalledTimes(1);
    expect(readStore()).toBe(beforeStore);
    expect(ipfsCalls).toBe(0);
  });

  it("rejects replaying a proof for one wallet under another claimed wallet", async () => {
    const handler = createFragmentedSetupHandler({ verifyPasskey: testVerifier });
    const original = await passkeyBody(BOUND_SIGNER);
    const replayed = {
      ...original,
      lookupIdHash: nextLookup(),
      walletAddress: OTHER_WALLET
    };
    const beforeStore = readStore();

    const res = await handler.POST(mkReq(replayed));

    expect(res.status).toBe(403);
    expect(testVerifier).toHaveBeenCalledTimes(1);
    expect(testVerifier.mock.calls[0]?.[0]).toEqual({
      walletAddress: OTHER_WALLET,
      message: setupMessage(OTHER_WALLET),
      signature: original.signature
    });
    expect(readStore()).toBe(beforeStore);
    expect(ipfsCalls).toBe(0);
  });

  it.each([
    ["throws synchronously", () => {
      throw new Error("verifier failure detail");
    }],
    ["rejects asynchronously", async () => {
      throw new Error("verifier failure detail");
    }]
  ])("rejects when the verifier %s", async (_label, verifier) => {
    const handler = createFragmentedSetupHandler({
      verifyPasskey: verifier as FragmentedPasskeyVerifier
    });
    const body = await passkeyBody();
    const beforeStore = readStore();

    const res = await handler.POST(mkReq(body));
    const text = await res.text();

    expect(res.status).toBe(403);
    expect(text).not.toContain("verifier failure detail");
    expect(readStore()).toBe(beforeStore);
    expect(ipfsCalls).toBe(0);
  });

  it("rejects a verifier result that is not exactly true", async () => {
    const handler = createFragmentedSetupHandler({
      verifyPasskey: (() => ({ ok: true })) as unknown as FragmentedPasskeyVerifier
    });
    const body = await passkeyBody();

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(ipfsCalls).toBe(0);
  });

  it("rejects legacy 0xpasskey signatures without calling the verifier", async () => {
    const verifier = vi.fn<FragmentedPasskeyVerifier>(async () => true);
    const handler = createFragmentedSetupHandler({ verifyPasskey: verifier });
    const body = await passkeyBody(BOUND_SIGNER, {
      signature: `0xpasskey${"00".repeat(65)}`
    });

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(verifier).not.toHaveBeenCalled();
    expect(ipfsCalls).toBe(0);
  });

  it("rejects passkey auth combined with ownerAddress without calling the verifier", async () => {
    const verifier = vi.fn<FragmentedPasskeyVerifier>(async () => true);
    const handler = createFragmentedSetupHandler({ verifyPasskey: verifier });
    const body = await passkeyBody(BOUND_SIGNER, { ownerAddress: OTHER_SIGNER.address });

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(verifier).not.toHaveBeenCalled();
    expect(ipfsCalls).toBe(0);
  });

  it("keeps the VK_REQUIRE_AA_AUTH gate closed for direct passkey proofs", async () => {
    const previous = process.env.VK_REQUIRE_AA_AUTH;
    process.env.VK_REQUIRE_AA_AUTH = "1";
    try {
      const verifier = vi.fn<FragmentedPasskeyVerifier>(async () => true);
      const handler = createFragmentedSetupHandler({ verifyPasskey: verifier });
      const body = await passkeyBody();

      const res = await handler.POST(mkReq(body));

      expect(res.status).toBe(403);
      expect(verifier).not.toHaveBeenCalled();
      expect(ipfsCalls).toBe(0);
    } finally {
      if (previous === undefined) delete process.env.VK_REQUIRE_AA_AUTH;
      else process.env.VK_REQUIRE_AA_AUTH = previous;
    }
  });

  it("keeps ordinary EOA signatures working and never calls the passkey verifier", async () => {
    const verifier = vi.fn<FragmentedPasskeyVerifier>(async () => true);
    const handler = createFragmentedSetupHandler({ verifyPasskey: verifier });
    const signature = await EOA.signMessage({ message: setupMessage(EOA.address) });
    const body = {
      lookupIdHash: nextLookup(),
      encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
      threshold: 2,
      total: 3,
      walletAddress: EOA.address,
      signature
    };

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(200);
    expect(verifier).not.toHaveBeenCalled();
  });

  it("keeps ordinary EOA rejection working when a passkey verifier is configured", async () => {
    const verifier = vi.fn<FragmentedPasskeyVerifier>(async () => true);
    const handler = createFragmentedSetupHandler({ verifyPasskey: verifier });
    const body = {
      lookupIdHash: nextLookup(),
      encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
      threshold: 2,
      total: 3,
      walletAddress: EOA.address,
      signature: "0xdeadbeef"
    };

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(403);
    expect(verifier).not.toHaveBeenCalled();
    expect(ipfsCalls).toBe(0);
  });

  it("keeps delegated EOA signatures working and never calls the passkey verifier", async () => {
    const verifier = vi.fn<FragmentedPasskeyVerifier>(async () => true);
    const handler = createFragmentedSetupHandler({ verifyPasskey: verifier });
    const sessionId = "vk-passkey-regression-session";
    const expiryTimestamp = Math.floor(Date.now() / 1000) + 600;
    const delegationSignature = await EOA.signMessage({
      message: autosaveDelegationVerifyMessages(sessionId, expiryTimestamp)[0]
    });
    const body = {
      lookupIdHash: nextLookup(),
      encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
      threshold: 2,
      total: 3,
      walletAddress: EOA.address,
      delegationSignature,
      sessionId,
      expiryTimestamp
    };

    const res = await handler.POST(mkReq(body));

    expect(res.status).toBe(200);
    expect(verifier).not.toHaveBeenCalled();
  });

  it("exposes OPTIONS and rejects an invalid verifier configuration", async () => {
    const handler = createFragmentedSetupHandler();
    const res = await handler.OPTIONS(
      new Request("https://app.vaultkeepr.xyz/api/fragmented/setup", { method: "OPTIONS" })
    );
    expect(res.status).toBe(204);

    expect(() =>
      createFragmentedSetupHandler({
        verifyPasskey: "not-a-function" as unknown as FragmentedPasskeyVerifier
      })
    ).toThrow("verifyPasskey must be a function");
  });
});
