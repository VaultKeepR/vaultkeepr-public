import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildPairPayload,
  buildPairSendUri,
  buildPairUri,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  type Vault
} from "@vaultkeepr/core";
import {
  PAIR_PASTE_MAX_PAYLOAD_CHARS,
  PAIR_PASTE_POLL_INTERVAL_MS,
  PAIR_PASTE_POLL_TIMEOUT_MS,
  acceptSendSession,
  decryptReceivedPairVault,
  mergeReceivedVault,
  parsePastedPairCode
} from "../pairPaste";
import { deriveWebLocalIdentityAccount, generateVaultSecretKey } from "../webLocalIdentity";

function entry(id: string, password: string, modifiedAt: number): Record<string, unknown> {
  return {
    id,
    title: `Entry ${id}`,
    url: "https://example.com",
    username: "ada",
    password,
    modifiedAt
  };
}

function makeVault(entries: Array<Record<string, unknown>>, secretKey?: string): Vault {
  return {
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    entries: entries as unknown as Vault["entries"],
    folders: [],
    documents: [],
    cloudFiles: [],
    cloudFolders: [],
    ...(secretKey ? { secretKey } : {})
  } as unknown as Vault;
}

describe("parsePastedPairCode", () => {
  it("parses a vk-pair-send code as a send session to receive", () => {
    const keypair = generatePairKeypair();
    const uri = buildPairSendUri("session-abc123", keypair.publicKeyHex);
    expect(parsePastedPairCode(uri)).toEqual({
      kind: "send",
      sessionId: "session-abc123",
      publicKeyHex: keypair.publicKeyHex
    });
  });

  it("parses a vk-pair offer as a receive-mode session offer", () => {
    const keypair = generatePairKeypair();
    const uri = buildPairUri("session-abc123", keypair.publicKeyHex);
    expect(parsePastedPairCode(uri)).toEqual({
      kind: "receive-offer",
      sessionId: "session-abc123",
      publicKeyHex: keypair.publicKeyHex
    });
  });

  it("rejects non-pair input and malformed keys", () => {
    expect(parsePastedPairCode("https://example.com/vault")).toBeNull();
    expect(parsePastedPairCode("vk-pair-send://short/abcd")).toBeNull();
    expect(parsePastedPairCode(`vk-pair://session-abc123/${"z".repeat(130)}`)).toBeNull();
    expect(parsePastedPairCode("")).toBeNull();
  });

  it("trims whitespace around the pasted code", () => {
    const keypair = generatePairKeypair();
    const uri = buildPairSendUri("session-abc123", keypair.publicKeyHex);
    expect(parsePastedPairCode(`  ${uri}\n`)).toEqual({
      kind: "send",
      sessionId: "session-abc123",
      publicKeyHex: keypair.publicKeyHex
    });
  });
});

describe("acceptSendSession", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the receiver public key to the accept endpoint", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const accepted = await acceptSendSession("session-abc123", "a".repeat(130));
    expect(accepted).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pair/session-abc123/accept",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("returns false when the session is missing, expired or already accepted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "nope" }), { status: 404 }))
    );
    await expect(acceptSendSession("session-abc123", "a".repeat(130))).resolves.toBe(false);
  });

  it("throws on unexpected server errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "boom" }), { status: 500 }))
    );
    await expect(acceptSendSession("session-abc123", "a".repeat(130))).rejects.toThrow();
  });
});

describe("decryptReceivedPairVault", () => {
  it("decrypts a sender payload into a parsed vault", async () => {
    const sender = generatePairKeypair();
    const receiver = generatePairKeypair();
    const shared = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const vault = makeVault([entry("e1", "pw1", 100), entry("e2", "pw2", 200)], "b".repeat(64));
    const payload = buildPairPayload(vault, "master-pw", "password", "0xabc", "LIC-1");
    const encrypted = encryptForPair(JSON.stringify(payload), shared);
    const received = decryptReceivedPairVault(receiver, encrypted, sender.publicKeyHex);
    expect(received.entries).toHaveLength(2);
    expect(received.entries.map((e) => e.id).sort()).toEqual(["e1", "e2"]);
    expect(received.secretKey).toBe("b".repeat(64));
  });

  it("throws on a payload encrypted for another key", () => {
    const sender = generatePairKeypair();
    const receiver = generatePairKeypair();
    const stranger = generatePairKeypair();
    const shared = derivePairSecret(sender.privateKey, receiver.publicKeyHex);
    const vault = makeVault([entry("e1", "pw1", 100)]);
    const payload = buildPairPayload(vault, "master-pw", "password");
    const encrypted = encryptForPair(JSON.stringify(payload), shared);
    expect(() => decryptReceivedPairVault(stranger, encrypted, sender.publicKeyHex)).toThrow();
  });
});

describe("mergeReceivedVault", () => {
  it("adds entries that exist only in the received vault", () => {
    const local = makeVault([entry("local-1", "pw", 100)]);
    const received = makeVault([entry("remote-1", "pw", 100)]);
    const merged = mergeReceivedVault(local, received);
    const ids = merged.entries.map((e) => e.id).sort();
    expect(ids).toEqual(["local-1", "remote-1"]);
  });

  it("keeps entries that exist only in the local vault", () => {
    const local = makeVault([entry("local-1", "pw", 100), entry("local-2", "pw", 100)]);
    const received = makeVault([]);
    const merged = mergeReceivedVault(local, received);
    expect(merged.entries.map((e) => e.id).sort()).toEqual(["local-1", "local-2"]);
  });

  it("lets a received modification of a shared entry win", () => {
    const local = makeVault([entry("shared", "old-pw", 100)]);
    const received = makeVault([entry("shared", "new-pw", 200)]);
    const merged = mergeReceivedVault(local, received);
    const shared = merged.entries.find((e) => e.id === "shared");
    expect(shared?.password).toBe("new-pw");
  });

  it("returns a vault that still parses locally after merge", () => {
    const local = makeVault([entry("local-1", "pw", 100)]);
    const received = makeVault([entry("remote-1", "pw", 100)]);
    const merged = mergeReceivedVault(local, received);
    expect(merged.version).toBe(1);
    expect(merged.createdAt).toBe(local.createdAt);
  });

  it("adopts the sender secretKey so the sync identity matches the sender across merge", async () => {
    const senderSecretKey = "c".repeat(64);
    const local = makeVault([entry("local-1", "pw", 100)], generateVaultSecretKey());
    const received = makeVault([entry("remote-1", "pw", 200)], senderSecretKey);
    const merged = mergeReceivedVault(local, received);
    expect(merged.secretKey).toBe(senderSecretKey);
    const senderIdentity = await deriveWebLocalIdentityAccount("merge-pw", senderSecretKey);
    const mergedIdentity = await deriveWebLocalIdentityAccount("merge-pw", merged.secretKey!);
    expect(mergedIdentity.address).toBe(senderIdentity.address);
  });

  it("falls back to the local secretKey when the received vault carries none", () => {
    const localSecretKey = generateVaultSecretKey();
    const local = makeVault([entry("local-1", "pw", 100)], localSecretKey);
    const received = makeVault([entry("remote-1", "pw", 200)]);
    const merged = mergeReceivedVault(local, received);
    expect(merged.secretKey).toBe(localSecretKey);
  });

  it("adopts the received secretKey when the local vault has none", () => {
    const local = makeVault([entry("local-1", "pw", 100)]);
    const received = makeVault([entry("remote-1", "pw", 200)], "c".repeat(64));
    const merged = mergeReceivedVault(local, received);
    expect(merged.secretKey).toBe("c".repeat(64));
  });
});

describe("pair paste constants", () => {
  it("mirror the server payload limit and polling cadence", () => {
    expect(PAIR_PASTE_MAX_PAYLOAD_CHARS).toBe(10_485_760);
    expect(PAIR_PASTE_POLL_INTERVAL_MS).toBe(1_500);
    expect(PAIR_PASTE_POLL_TIMEOUT_MS).toBe(60_000);
  });
});
