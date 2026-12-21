import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEmptyVault,
  decryptFromPair,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  parsePairPayload,
  parsePairSendUri
} from "@vaultkeepr/core";
import {
  PAIR_SEND_DEVICE_NAME_MAX,
  PAIR_SEND_POLL_INTERVAL_MS,
  PAIR_SEND_URI_SCHEME,
  buildPairSendPayload,
  buildPairSendUri,
  encryptVaultForReceiver,
  formatPairSendCountdown,
  pairAuthType,
  pairSendSecondsLeft,
  pollSendOnce,
  startSendRequest,
  submitEncryptedVault
} from "../pairSend";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function fetchMock(): ReturnType<typeof vi.fn> {
  return globalThis.fetch as ReturnType<typeof vi.fn>;
}

describe("buildPairSendPayload round-trip with the receiver parser", () => {
  it("survives JSON serialization and parses back with every field intact", () => {
    const vault = {
      ...createEmptyVault(),
      entries: [
        {
          id: "e1",
          title: "Mail",
          username: "ada@example.com",
          password: "s3cret",
          favorite: false,
          history: [],
          customFields: []
        }
      ]
    };
    const payload = buildPairSendPayload(vault, "master-pw", "password", "0xabc", "LIC-1", "sk-1");
    expect(payload.version).toBe(1);
    const parsed = parsePairPayload(JSON.stringify(payload));
    expect(parsed.vault).toEqual(vault);
    expect(parsed.masterPassword).toBe("master-pw");
    expect(parsed.authType).toBe("password");
    expect(parsed.walletAddress).toBe("0xabc");
    expect(parsed.licenseKey).toBe("LIC-1");
    expect(parsed.secretKey).toBe("sk-1");
    expect(parsed.transferredAt).toBeGreaterThan(0);
  });

  it("round-trips through the exact receiver crypto path used by the phone scanner", () => {
    const sender = generatePairKeypair();
    const phone = generatePairKeypair();
    const vault = { ...createEmptyVault(), entries: [] };
    const payload = buildPairSendPayload(vault, "master-pw", "password");
    const senderSecret = derivePairSecret(sender.privateKey, phone.publicKeyHex);
    const encrypted = encryptForPair(JSON.stringify(payload), senderSecret);
    const phoneSecret = derivePairSecret(phone.privateKey, sender.publicKeyHex);
    const parsed = parsePairPayload(decryptFromPair(encrypted, phoneSecret));
    expect(parsed.masterPassword).toBe("master-pw");
    expect(parsed.authType).toBe("password");
    expect(parsed.vault).toEqual(vault);
  });
});

describe("buildPairSendUri", () => {
  it("emits the vk-pair-send:// format the phone scanner parses back", () => {
    const keypair = generatePairKeypair();
    const uri = buildPairSendUri("session-abc123", keypair.publicKeyHex);
    expect(uri).toBe(`vk-pair-send://session-abc123/${keypair.publicKeyHex}`);
    expect(uri.startsWith(PAIR_SEND_URI_SCHEME)).toBe(true);
    expect(parsePairSendUri(uri)).toEqual({
      sessionId: "session-abc123",
      publicKeyHex: keypair.publicKeyHex
    });
  });
});

describe("pairSendSecondsLeft", () => {
  it("floors the remaining seconds from expiry", () => {
    expect(pairSendSecondsLeft(10_000, 1_500)).toBe(8);
    expect(pairSendSecondsLeft(10_000, 10_000)).toBe(0);
  });

  it("clamps to zero when the deadline has passed", () => {
    expect(pairSendSecondsLeft(1_000, 60_000)).toBe(0);
    expect(pairSendSecondsLeft(0, 1)).toBe(0);
  });
});

describe("formatPairSendCountdown", () => {
  it("formats m:ss with zero padding", () => {
    expect(formatPairSendCountdown(0)).toBe("0:00");
    expect(formatPairSendCountdown(65)).toBe("1:05");
    expect(formatPairSendCountdown(300)).toBe("5:00");
    expect(formatPairSendCountdown(-3)).toBe("0:00");
  });
});

describe("pairAuthType", () => {
  it("marks 64-character secrets as passkey derived", () => {
    expect(pairAuthType("a".repeat(64))).toBe("passkey");
  });

  it("marks every other secret as password", () => {
    expect(pairAuthType("correct horse battery staple")).toBe("password");
    expect(pairAuthType("a".repeat(63))).toBe("password");
    expect(pairAuthType("a".repeat(65))).toBe("password");
  });
});

describe("startSendRequest", () => {
  it("creates a send-mode session and returns the QR URI", async () => {
    fetchMock().mockResolvedValueOnce(
      new Response(JSON.stringify({ sessionId: "sid-1", expiresAt: 999_999 }), { status: 200 })
    );
    const req = await startSendRequest("VaultKeepR Web");
    expect(req.sessionId).toBe("sid-1");
    expect(req.expiresAt).toBe(999_999);
    expect(req.uri).toContain("vk-pair-send://");
    expect(req.keypair.publicKeyHex).toHaveLength(130);
    expect(req.keypair.privateKey).toBeInstanceOf(Uint8Array);
    const [url, init] = fetchMock().mock.calls[0];
    expect(url).toBe("/api/pair");
    expect(init.method).toBe("POST");
    expect(init.headers["content-type"]).toBe("application/json");
    const body = JSON.parse(init.body);
    expect(body.mode).toBe("send");
    expect(body.publicKeyHex).toHaveLength(130);
    expect(body.deviceName).toBe("VaultKeepR Web");
  });

  it("truncates the device name to 100 characters", async () => {
    fetchMock().mockResolvedValueOnce(
      new Response(JSON.stringify({ sessionId: "sid-2", expiresAt: 1 }), { status: 200 })
    );
    await startSendRequest("d".repeat(150));
    const [, init] = fetchMock().mock.calls[0];
    expect(JSON.parse(init.body).deviceName).toHaveLength(100);
  });

  it("throws on rate limit 429", async () => {
    fetchMock().mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(startSendRequest("VaultKeepR Web")).rejects.toThrow();
  });
});

describe("pollSendOnce", () => {
  it("returns pending while no receiver has accepted", async () => {
    fetchMock().mockResolvedValueOnce(
      new Response(JSON.stringify({ completed: false, expiresAt: 9, receiverPublicKeyHex: null }), { status: 200 })
    );
    const result = await pollSendOnce("sid");
    expect(result.status).toBe("pending");
    expect(result.receiverPublicKeyHex).toBeUndefined();
    const [url] = fetchMock().mock.calls[0];
    expect(url).toBe("/api/pair/sid/status");
  });

  it("returns the receiver public key once the phone accepted the session", async () => {
    const phone = generatePairKeypair();
    fetchMock().mockResolvedValueOnce(
      new Response(JSON.stringify({ completed: false, receiverPublicKeyHex: phone.publicKeyHex }), { status: 200 })
    );
    const result = await pollSendOnce("sid");
    expect(result.status).toBe("accepted");
    expect(result.receiverPublicKeyHex).toBe(phone.publicKeyHex);
  });

  it("maps 404 to expired", async () => {
    fetchMock().mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect(await pollSendOnce("sid")).toEqual({ status: "expired" });
  });

  it("maps 410 to expired", async () => {
    fetchMock().mockResolvedValueOnce(new Response("{}", { status: 410 }));
    expect(await pollSendOnce("sid")).toEqual({ status: "expired" });
  });

  it("throws on unexpected error status 500", async () => {
    fetchMock().mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(pollSendOnce("sid")).rejects.toThrow();
  });
});

describe("submitEncryptedVault", () => {
  it("posts the encrypted payload with the sender public key", async () => {
    fetchMock().mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await submitEncryptedVault("sid", "a".repeat(130), "cafe");
    const [url, init] = fetchMock().mock.calls[0];
    expect(url).toBe("/api/pair/sid");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ sourcePublicKeyHex: "a".repeat(130), encryptedPayload: "cafe" });
  });

  it("throws when the session is gone", async () => {
    fetchMock().mockResolvedValueOnce(new Response("{}", { status: 404 }));
    await expect(submitEncryptedVault("sid", "a".repeat(130), "cafe")).rejects.toThrow();
  });
});
