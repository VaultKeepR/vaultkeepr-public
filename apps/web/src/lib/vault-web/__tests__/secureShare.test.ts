import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { decryptCloudShare, encryptCloudFile } from "@vaultkeepr/cloud/dist/index.mjs";
import { bytesToHex, computeApiPinHash, type CloudFile } from "@vaultkeepr/core";
import {
  createShare,
  fetchShareMeta,
  listShareRecords,
  receiveShare,
  removeShareRecord,
  revokeShare,
  upsertShareRecord
} from "../secureShare";

const ADDRESS = "0xAbC0000000000000000000000000000000000001";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const MAX_RANDOM_CHUNK = 65536;

interface CreateBody {
  id: string;
  blob: string;
  expiresAt: number;
  maxViews: number;
  pinHash: string;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let offset = 0; offset < length; offset += MAX_RANDOM_CHUNK) {
    crypto.getRandomValues(out.subarray(offset, Math.min(offset + MAX_RANDOM_CHUNK, length)));
  }
  return out;
}

function decryptBlobForTest(blob: string, url: string, pin: string): { fileName: string; encryptionKeyHex: string; ownerWallet?: string } {
  const payload = decryptCloudShare(blob, urlFragment(url), pin);
  return {
    fileName: payload.fileName,
    encryptionKeyHex: payload.encryptionKeyHex,
    ownerWallet: payload.ownerWallet || undefined
  };
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

let storageMap: Map<string, string>;
let fragmentHexes: string[];
let uploadedWallet: string | null;
let createdBody: CreateBody | null;
let fetchMock: Mock;

async function buildFile(data: Uint8Array, masterKey: Uint8Array): Promise<CloudFile> {
  const encrypted = await encryptCloudFile(data, masterKey);
  fragmentHexes = encrypted.fragments.map((fragment) => bytesToHex(fragment));
  uploadedWallet = ADDRESS.toLowerCase();
  return {
    id: "file-1",
    category: "document",
    fileName: "notes.txt",
    folder: "Documents",
    fragments: encrypted.fragments.map((_, index) => `cid_${index}`),
    nonce: encrypted.nonce,
    originalSize: data.length,
    mimeType: "text/plain",
    fragmentCount: encrypted.fragmentCount,
    contentHash: encrypted.contentHash,
    wrappedKey: encrypted.wrappedKey,
    addedAt: new Date().toISOString()
  };
}

async function fetchMockImpl(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = requestUrl(input);
  if (url === "/api/share") {
    createdBody = JSON.parse(String(init?.body ?? "{}")) as CreateBody;
    return new Response(
      JSON.stringify({ id: createdBody.id, expiresAt: createdBody.expiresAt }),
      { status: 200 }
    );
  }
  if (url.startsWith("/api/share/") && init?.method === "POST") {
    const body = JSON.parse(String(init?.body ?? "{}")) as { pinHash?: string };
    if (!createdBody || body.pinHash !== createdBody.pinHash) {
      return new Response("{}", { status: 403 });
    }
    return new Response(JSON.stringify({ blob: createdBody.blob }), { status: 200 });
  }
  if (url.startsWith("/api/share/") && init?.method === "DELETE") {
    createdBody = null;
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (url.startsWith("/api/share/")) {
    if (!createdBody) return new Response("{}", { status: 404 });
    return new Response(
      JSON.stringify({
        id: createdBody.id,
        expiresAt: createdBody.expiresAt,
        maxViews: createdBody.maxViews,
        viewCount: 0,
        createdAt: createdBody.expiresAt
      }),
      { status: 200 }
    );
  }
  if (url.startsWith("/api/cloud/download")) {
    const params = new URL(url, "http://localhost").searchParams;
    const wallet = params.get("wallet");
    if (uploadedWallet !== null && wallet !== uploadedWallet) {
      return new Response("wallet-mismatch", { status: 404 });
    }
    const cid = params.get("cid") ?? "";
    const hex = fragmentHexes[Number(cid.replace("cid_", ""))];
    if (hex === undefined) return new Response("missing", { status: 404 });
    return new Response(hex, { status: 200 });
  }
  return new Response("unmocked", { status: 500 });
}

function fetchCalls(): Array<{ url: string; init?: RequestInit }> {
  return (fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit?]>).map(([input, init]) => ({
    url: requestUrl(input),
    init
  }));
}

beforeEach(() => {
  storageMap = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string): string | null => (storageMap.has(key) ? (storageMap.get(key) as string) : null),
    setItem: (key: string, value: string): void => {
      storageMap.set(key, String(value));
    },
    removeItem: (key: string): void => {
      storageMap.delete(key);
    }
  });
  fragmentHexes = [];
  uploadedWallet = null;
  createdBody = null;
  fetchMock = vi.fn(fetchMockImpl);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createShare", () => {
  it("POSTs the share with a pinHash consistent with the pin and returns a key-bearing url", async () => {
    const source = randomBytes(2048);
    const masterKey = randomBytes(32);
    const file = await buildFile(source, masterKey);
    const before = Date.now();

    const result = await createShare(
      file,
      bytesToHex(masterKey),
      { ttl: "24h", isPublic: false, maxViews: 5, message: "hello", senderLabel: "Justin" },
      "246810",
      ADDRESS
    );

    const first = fetchCalls()[0];
    expect(first.url).toBe("/api/share");
    expect(first.init?.method).toBe("POST");
    const body = JSON.parse(String(first.init?.body ?? "{}")) as CreateBody;
    expect(body.id).toBe(result.shareId);
    expect(body.pinHash).toBe(computeApiPinHash("246810", urlFragment(result.url)));
    expect(body.pinHash).toMatch(/^[0-9a-f]{64}$/);
    expect(body.maxViews).toBe(5);
    expect(body.blob).toMatch(/^[0-9a-f]+$/);
    expect(body.blob.length).toBeGreaterThan(96);
    expect(result.pin).toBe("246810");
    expect(result.url).toMatch(/^https:\/\/cloud\.vaultkeepr\.xyz\/s\//);
    expect(result.url.startsWith(`https://cloud.vaultkeepr.xyz/s/${result.shareId}#`)).toBe(true);
    expect(result.url.slice(result.url.indexOf("#") + 1)).toMatch(/^[0-9a-f]{64,130}$/);
    expect(Math.abs(result.expiresAt - (before + DAY_MS))).toBeLessThan(5_000);

    const payload = decryptBlobForTest(body.blob, result.url, result.pin);
    expect(payload.fileName).toBe("notes.txt");
    expect(payload.encryptionKeyHex).not.toBe(bytesToHex(masterKey));
    expect(payload.encryptionKeyHex).toMatch(/^[0-9a-f]{64}$/);
    expect(payload.ownerWallet).toBe(ADDRESS.toLowerCase());

    const records = listShareRecords();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: result.shareId,
      fileName: "notes.txt",
      mimeType: "text/plain",
      size: 2048,
      isPublic: false,
      maxViews: 5
    });
    const rawRecord = storageMap.get("vk-share-records") ?? "";
    const recordKeys = Object.keys((JSON.parse(rawRecord) as Array<Record<string, unknown>>)[0]);
    expect(recordKeys).not.toContain("pin");
    expect(recordKeys).not.toContain("url");
    expect(recordKeys).not.toContain("keyHex");
    expect(rawRecord).not.toContain(result.url.slice(result.url.indexOf("#") + 1));
  });

  it("generates a six digit pin when none is provided", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const result = await createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: false });
    expect(result.pin).toMatch(/^\d{6}$/);
    const body = JSON.parse(String(fetchCalls()[0].init?.body ?? "{}")) as CreateBody;
    expect(body.pinHash).toBe(computeApiPinHash(result.pin, urlFragment(result.url)));
  });

  it("uses an empty pin and its hash for public shares", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const result = await createShare(file, bytesToHex(masterKey), { ttl: "7d", isPublic: true });
    expect(result.pin).toBe("");
    const body = JSON.parse(String(fetchCalls()[0].init?.body ?? "{}")) as CreateBody;
    expect(body.pinHash).toBe(computeApiPinHash("", urlFragment(result.url)));
    expect(result.expiresAt).toBeGreaterThan(Date.now() + 7 * DAY_MS - 5_000);
  });

  it.each([
    ["1h", HOUR_MS],
    ["7d", 7 * DAY_MS]
  ] as const)("maps ttl %s to a %s ms offset", async (ttl, offset) => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const before = Date.now();
    const result = await createShare(file, bytesToHex(masterKey), { ttl, isPublic: true });
    expect(Math.abs(result.expiresAt - (before + offset))).toBeLessThan(5_000);
  });

  it("maps evergreen to expiresAt 0 with a far future server expiry", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const result = await createShare(file, bytesToHex(masterKey), { ttl: "evergreen", isPublic: true });
    expect(result.expiresAt).toBe(0);
    const body = JSON.parse(String(fetchCalls()[0].init?.body ?? "{}")) as CreateBody;
    expect(body.expiresAt).toBeGreaterThan(Date.now() + 50 * 365 * DAY_MS);
  });

  it("maps server failures to share-create-failed-<status>", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(
      createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: false })
    ).rejects.toThrow("share-create-failed-500");
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(
      createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: false })
    ).rejects.toThrow("share-create-failed-429");
    expect(listShareRecords()).toEqual([]);
  });
});

describe("receiveShare", () => {
  it("decrypts the shared cloud file back to bytes identical to the source", async () => {
    const source = randomBytes(2048);
    const masterKey = randomBytes(32);
    const file = await buildFile(source, masterKey);
    const created = await createShare(
      file,
      bytesToHex(masterKey),
      { ttl: "24h", isPublic: false },
      "246810",
      ADDRESS
    );

    const received = await receiveShare(created.shareId, urlFragment(created.url), created.pin);

    expect(received.fileName).toBe("notes.txt");
    expect(received.mimeType).toBe("text/plain");
    expect(bytesEqual(received.data, source)).toBe(true);
    const downloadCalls = fetchCalls().filter((call) => call.url === `/api/share/${created.shareId}`);
    expect(downloadCalls).toHaveLength(1);
    const downloadBody = JSON.parse(String(downloadCalls[0].init?.body ?? "{}")) as { pinHash: string };
    expect(downloadBody.pinHash).toBe(computeApiPinHash("246810", urlFragment(created.url)));
    const fragmentCalls = fetchCalls().filter((call) => call.url.startsWith("/api/cloud/download"));
    expect(fragmentCalls).toHaveLength(file.fragments.length);
    expect(
      fragmentCalls.every((call, index) => {
        const params = new URL(call.url, "http://localhost").searchParams;
        return (
          params.get("cid") === `cid_${index}` &&
          params.get("wallet") === ADDRESS.toLowerCase()
        );
      })
    ).toBe(true);
  });

  it("downloads public shares with the empty pin hash", async () => {
    const source = randomBytes(1024);
    const masterKey = randomBytes(32);
    const file = await buildFile(source, masterKey);
    const created = await createShare(
      file,
      bytesToHex(masterKey),
      { ttl: "evergreen", isPublic: true },
      undefined,
      ADDRESS
    );

    const received = await receiveShare(created.shareId, urlFragment(created.url), null);

    expect(bytesEqual(received.data, source)).toBe(true);
    const downloadBody = JSON.parse(
      String(fetchCalls().find((call) => call.url === `/api/share/${created.shareId}`)?.init?.body ?? "{}")
    ) as { pinHash: string };
    expect(downloadBody.pinHash).toBe(computeApiPinHash("", urlFragment(created.url)));
    const fragmentCalls = fetchCalls().filter((call) => call.url.startsWith("/api/cloud/download"));
    expect(
      fragmentCalls.every((call) => new URL(call.url, "http://localhost").searchParams.get("wallet") === ADDRESS.toLowerCase())
    ).toBe(true);
  });

  it("fails with cloud-download-failed-404 when the payload lacks ownerWallet", async () => {
    const source = randomBytes(1024);
    const masterKey = randomBytes(32);
    const file = await buildFile(source, masterKey);
    const created = await createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: true });

    await expect(
      receiveShare(created.shareId, urlFragment(created.url), null)
    ).rejects.toThrow("cloud-download-failed-404");
  });

  it("rejects a wrong pin with share-download-failed-403", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const created = await createShare(
      file,
      bytesToHex(masterKey),
      { ttl: "24h", isPublic: false },
      "246810"
    );
    await expect(
      receiveShare(created.shareId, urlFragment(created.url), "000000")
    ).rejects.toThrow("share-download-failed-403");
  });

  it("maps blob download failures to share-download-failed-<status>", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const created = await createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: true });
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(
      receiveShare(created.shareId, urlFragment(created.url), null)
    ).rejects.toThrow("share-download-failed-500");
  });
});

describe("fetchShareMeta", () => {
  it("GETs the share metadata", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const created = await createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: true });
    const meta = await fetchShareMeta(created.shareId);
    expect(meta.id).toBe(created.shareId);
    expect(meta.maxViews).toBe(0);
    expect(meta.viewCount).toBe(0);
    const metaCall = fetchCalls()[1];
    expect(metaCall.url).toBe(`/api/share/${created.shareId}`);
    expect(metaCall.init).toBeUndefined();
  });

  it("maps missing shares to share-meta-failed-404", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    await expect(fetchShareMeta("missing-id")).rejects.toThrow("share-meta-failed-404");
  });
});

describe("revokeShare", () => {
  it("DELETEs the share and purges the registry entry", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const created = await createShare(
      file,
      bytesToHex(masterKey),
      { ttl: "24h", isPublic: false },
      "246810"
    );
    expect(listShareRecords()).toHaveLength(1);

    await revokeShare(created.shareId);

    const revokeCall = fetchCalls()[1];
    expect(revokeCall.url).toBe(`/api/share/${created.shareId}`);
    expect(revokeCall.init?.method).toBe("DELETE");
    expect(listShareRecords()).toEqual([]);
  });

  it("keeps the registry entry when the server rejects the revocation", async () => {
    const masterKey = randomBytes(32);
    const file = await buildFile(randomBytes(256), masterKey);
    const created = await createShare(file, bytesToHex(masterKey), { ttl: "24h", isPublic: true });
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(revokeShare(created.shareId)).rejects.toThrow("share-revoke-failed-500");
    expect(listShareRecords()).toHaveLength(1);
  });
});

describe("share record registry", () => {
  it("persists records across calls and upserts by id", async () => {
    const masterKey = randomBytes(32);
    const first = await buildFile(randomBytes(128), masterKey);
    const second = await buildFile(randomBytes(256), masterKey);
    await createShare(first, bytesToHex(masterKey), { ttl: "24h", isPublic: false }, "111111");
    await createShare(second, bytesToHex(masterKey), { ttl: "evergreen", isPublic: true });

    const records = listShareRecords();
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.fileName)).toEqual(["notes.txt", "notes.txt"]);
    expect(records[0].isPublic).toBe(false);
    expect(records[1].isPublic).toBe(true);
    expect(records[1].expiresAt).toBe(0);
    expect(records[0].ownerAddress).toBeUndefined();

    await createShare(
      first,
      bytesToHex(masterKey),
      { ttl: "1h", isPublic: false },
      "222222",
      ADDRESS
    );
    const refreshed = listShareRecords();
    expect(refreshed).toHaveLength(3);
    const addressed = refreshed.find((record) => record.ownerAddress !== undefined);
    expect(addressed?.ownerAddress).toBe("0xabc0000000000000000000000000000000000001");

    removeShareRecord(refreshed[0].id);
    const afterRemove = listShareRecords();
    expect(afterRemove).toHaveLength(2);
    expect(afterRemove.some((record) => record.id === refreshed[0].id)).toBe(false);
  });

  it("upserts and removes standalone records without touching unrelated ids", () => {
    upsertShareRecord({
      id: "share-a",
      fileName: "a.txt",
      mimeType: "text/plain",
      size: 1,
      expiresAt: 0,
      isPublic: true,
      maxViews: 0,
      createdAt: 1
    });
    upsertShareRecord({
      id: "share-b",
      fileName: "b.txt",
      mimeType: "application/pdf",
      size: 2,
      expiresAt: 10,
      isPublic: false,
      maxViews: 1,
      createdAt: 2
    });
    upsertShareRecord({
      id: "share-a",
      fileName: "a.txt",
      mimeType: "text/plain",
      size: 99,
      expiresAt: 0,
      isPublic: true,
      maxViews: 0,
      createdAt: 3
    });
    expect(listShareRecords()).toHaveLength(2);
    removeShareRecord("share-b");
    const records = listShareRecords();
    expect(records).toHaveLength(1);
    expect(records[0].id).toBe("share-a");
    expect(records[0].size).toBe(99);
  });

  it("returns an empty list for malformed registry content", () => {
    storageMap.set("vk-share-records", "not-json");
    expect(listShareRecords()).toEqual([]);
    storageMap.set("vk-share-records", JSON.stringify({ nope: true }));
    expect(listShareRecords()).toEqual([]);
  });
});

function urlFragment(url: string): string {
  return url.slice(url.indexOf("#") + 1);
}
