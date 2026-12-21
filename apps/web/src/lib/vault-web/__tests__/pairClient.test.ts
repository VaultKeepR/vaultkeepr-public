import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { startPairingRequest, pollPairingOnce } from "../pairClient";
import {
  generatePairKeypair,
  derivePairSecret,
  encryptForPair,
  buildPairPayload,
  createEmptyVault,
  getHiddenWalletFromPassword,
  decryptFromPair
} from "@vaultkeepr/core";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("startPairingRequest", () => {
  it("posts the public key and returns a vk-pair:// URI", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ sessionId: "sid-1", expiresAt: 999_999 }), { status: 200 })
    );
    const req = await startPairingRequest("Web Browser");
    expect(req.sessionId).toBe("sid-1");
    expect(req.expiresAt).toBe(999_999);
    expect(req.uri).toContain("vk-pair://");
    expect(req.keypair.publicKeyHex).toHaveLength(130);
    expect(req.keypair.privateKey).toBeInstanceOf(Uint8Array);
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers["content-type"]).toBe("application/json");
    const body = JSON.parse(init.body);
    expect(body.mode).toBe("receive");
    expect(body.publicKeyHex).toHaveLength(130);
    expect(body.deviceName).toBe("Web Browser");
  });

  it("truncates device name to 100 chars", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ sessionId: "sid-2", expiresAt: 1 }), { status: 200 })
    );
    await startPairingRequest("d".repeat(150));
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.deviceName).toHaveLength(100);
  });

  it("throws on rate limit 429", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(startPairingRequest("Web")).rejects.toThrow();
  });
});

describe("pollPairingOnce", () => {
  it("returns pending while not completed", async () => {
    const keypair = generatePairKeypair();
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ completed: false, expiresAt: 9 }), { status: 200 })
    );
    const result = await pollPairingOnce(keypair, "sid");
    expect(result.status).toBe("pending");
    expect(result.encryptedPayload).toBeUndefined();
    expect(result.sourcePublicKeyHex).toBeUndefined();
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/pair/sid/status");
  });

  it("decrypts and returns the payload when completed (round-trip with real sender crypto)", async () => {
    const receiver = generatePairKeypair();
    const sender = generatePairKeypair();
    const vault = createEmptyVault();
    const owner = await getHiddenWalletFromPassword("pair-test-pw");
    const pairPayload = buildPairPayload(vault, "pair-test-pw", "password", owner.address);
    const secret = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const encHex = encryptForPair(JSON.stringify(pairPayload), secret);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ completed: true, sourcePublicKeyHex: sender.publicKeyHex, encryptedPayload: encHex }), { status: 200 })
    );
    const result = await pollPairingOnce(receiver, "sid");
    expect(result.status).toBe("received");
    expect(result.encryptedPayload).toBe(encHex);
    expect(result.sourcePublicKeyHex).toBe(sender.publicKeyHex);
    const receiverSecret = derivePairSecret(receiver.privateKey, sender.publicKeyHex);
    const decrypted = decryptFromPair(encHex, receiverSecret);
    expect(JSON.parse(decrypted).masterPassword).toBe("pair-test-pw");
  }, 20_000);

  it("maps 404 to expired", async () => {
    const keypair = generatePairKeypair();
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 404 }));
    const result = await pollPairingOnce(keypair, "sid");
    expect(result.status).toBe("expired");
  });

  it("maps 410 consumed to expired", async () => {
    const keypair = generatePairKeypair();
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 410 }));
    const result = await pollPairingOnce(keypair, "sid");
    expect(result.status).toBe("expired");
  });

  it("throws on unexpected error status 500", async () => {
    const keypair = generatePairKeypair();
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(pollPairingOnce(keypair, "sid")).rejects.toThrow();
  });
});