import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  deleteCloudFileAndDetach,
  deleteCloudFileRemote,
  downloadAndDecryptCloudFile,
  encryptAndUploadCloudFile
} from "../cloudFilesOps";
import { CLOUD_MAX_TOTAL_QUOTA_FREE } from "@vaultkeepr/cloud/dist/index.mjs";
import { createEmptyVault } from "@vaultkeepr/core";

const ADDRESS = "0xAbC0000000000000000000000000000000000001";
const LOWERED = "0xabc0000000000000000000000000000000000001";
const UPLOAD_AUTH = { signature: "0xsig", message: "VaultKeepR Cloud Upload:" + LOWERED };

const MAX_RANDOM_CHUNK = 65536;

const fragmentStore = new Map<string, string>();
const deletedCids: string[] = [];
let failingDeleteCids: Set<string>;
let cidCounter = 0;
let fetchMock: Mock;

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let offset = 0; offset < length; offset += MAX_RANDOM_CHUNK) {
    crypto.getRandomValues(out.subarray(offset, Math.min(offset + MAX_RANDOM_CHUNK, length)));
  }
  return out;
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data.slice().buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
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

async function fetchMockImpl(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = requestUrl(input);
  if (url.startsWith("/api/cloud/upload")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as { encryptedPayload?: string };
    cidCounter += 1;
    const cid = `s3_test_${cidCounter}`;
    fragmentStore.set(cid, body.encryptedPayload ?? "");
    return new Response(JSON.stringify({ cid, updatedAt: 1000 + cidCounter }), { status: 200 });
  }
  if (url.startsWith("/api/cloud/download")) {
    const cid = new URL(url, "http://localhost").searchParams.get("cid") ?? "";
    const hex = fragmentStore.get(cid);
    if (hex === undefined) return new Response("missing", { status: 404 });
    return new Response(hex, { status: 200 });
  }
  if (url.startsWith("/api/cloud/delete")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as { cids?: string[] };
    const cids = body.cids ?? [];
    if (cids.some((cid) => failingDeleteCids.has(cid))) {
      return new Response("{}", { status: 500 });
    }
    for (const cid of cids) {
      fragmentStore.delete(cid);
      deletedCids.push(cid);
    }
    return new Response(JSON.stringify({ success: true, deleted: cids.length }), { status: 200 });
  }
  return new Response("unmocked", { status: 500 });
}

function fetchCalls(): Array<{ url: string; init?: RequestInit }> {
  return (fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit?]>).map(([input, init]) => ({
    url: requestUrl(input),
    init
  }));
}

function uploadedBodies(): Array<{ encryptedPayload: string; walletAddress: string }> {
  return fetchCalls()
    .filter((call) => call.url === "/api/cloud/upload")
    .map((call) => JSON.parse(String(call.init?.body ?? "{}")));
}

function deletedBodies(): Array<{ cids: string[]; walletAddress: string }> {
  return fetchCalls()
    .filter((call) => call.url === "/api/cloud/delete")
    .map((call) => JSON.parse(String(call.init?.body ?? "{}")));
}

function downloadedUrls(): string[] {
  return fetchCalls()
    .filter((call) => call.url.startsWith("/api/cloud/download"))
    .map((call) => call.url);
}

beforeEach(() => {
  fragmentStore.clear();
  deletedCids.length = 0;
  failingDeleteCids = new Set<string>();
  cidCounter = 0;
  fetchMock = vi.fn(fetchMockImpl);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("encryptAndUploadCloudFile", () => {
  it("uploads every encrypted fragment and returns a complete CloudFile record", async () => {
    const masterKey = randomBytes(32);
    const data = randomBytes(2048);

    const result = await encryptAndUploadCloudFile(data, "notes.txt", "text/plain", masterKey, ADDRESS, { auth: UPLOAD_AUTH });

    expect(result.vault).toBeUndefined();
    const file = result.file;
    expect(file.fragments).toEqual(["s3_test_1", "s3_test_2", "s3_test_3", "s3_test_4"]);
    expect(file.fragmentCount).toBe(4);
    expect(file.originalSize).toBe(2048);
    expect(file.mimeType).toBe("text/plain");
    expect(file.fileName).toBe("notes.txt");
    expect(file.folder).toBe("Documents");
    expect(file.category).toBe("document");
    expect(file.nonce).toMatch(/^[0-9a-f]{48}$/);
    expect(file.contentHash).toBe(await sha256Hex(data));
    expect(file.wrappedKey).toMatch(/^[0-9a-f]{144}$/);
    expect(Number.isNaN(Date.parse(file.addedAt))).toBe(false);
    expect(file.id.startsWith("doc-")).toBe(true);

    expect(uploadedBodies()).toHaveLength(4);
    for (const body of uploadedBodies()) {
      expect(body.walletAddress).toBe(LOWERED);
      expect(body.encryptedPayload).toMatch(/^[0-9a-f]+$/);
    }
  });

  it("honors a folder override and registers the file in the provided vault", async () => {
    const vault = createEmptyVault();
    const data = new Uint8Array(2048);
    data.set([0x89, 0x50, 0x4e, 0x47], 0);
    crypto.getRandomValues(data.subarray(4));

    const result = await encryptAndUploadCloudFile(data, "shot.png", "image/png", randomBytes(32), ADDRESS, {
      folder: "Private",
      vault,
      auth: UPLOAD_AUTH
    });

    expect(result.file.category).toBe("photo");
    expect(result.file.folder).toBe("Private");
    expect(result.vault).toBeDefined();
    expect(result.vault?.cloudFiles).toHaveLength(1);
    expect(result.vault?.cloudFiles?.[0]?.id).toBe(result.file.id);
    expect(result.vault?.cloudQuotaUsed).toBe(2048);
  });

  it("rejects files beyond the max size before any fetch", async () => {
    const data = randomBytes(25 * 1024 * 1024 + 1);

    await expect(
      encryptAndUploadCloudFile(data, "big.txt", "text/plain", randomBytes(32), ADDRESS)
    ).rejects.toThrow("cloud-file-invalid-too_large");
    expect(fetchCalls()).toHaveLength(0);
  });

  it("rejects when the quota is exhausted before any fetch", async () => {
    const data = randomBytes(16);

    await expect(
      encryptAndUploadCloudFile(data, "tiny.txt", "text/plain", randomBytes(32), ADDRESS, {
        quotaUsedBytes: CLOUD_MAX_TOTAL_QUOTA_FREE,
        maxQuotaBytes: CLOUD_MAX_TOTAL_QUOTA_FREE,
        auth: UPLOAD_AUTH
      })
    ).rejects.toThrow("cloud-quota-exceeded");
    expect(fetchCalls()).toHaveLength(0);
  });
});

describe("downloadAndDecryptCloudFile", () => {
  it("round-trips to the exact original bytes", async () => {
    const masterKey = randomBytes(32);
    const data = randomBytes(2048);
    const { file } = await encryptAndUploadCloudFile(data, "notes.txt", "text/plain", masterKey, ADDRESS, { auth: UPLOAD_AUTH });

    const out = await downloadAndDecryptCloudFile(file, masterKey, ADDRESS);

    expect(bytesEqual(out, data)).toBe(true);
    expect(downloadedUrls()).toEqual(
      file.fragments.map((cid) => `/api/cloud/download?cid=${cid}&wallet=${LOWERED}`)
    );
  });

  it("fails with a wrong master key", async () => {
    const masterKey = randomBytes(32);
    const data = randomBytes(2048);
    const { file } = await encryptAndUploadCloudFile(data, "notes.txt", "text/plain", masterKey, ADDRESS, { auth: UPLOAD_AUTH });

    await expect(downloadAndDecryptCloudFile(file, randomBytes(32), ADDRESS)).rejects.toThrow();
  });
});

describe("deleteCloudFileRemote", () => {
  it("issues exactly one delete call per fragment in order", async () => {
    const { file } = await encryptAndUploadCloudFile(
      randomBytes(2048),
      "notes.txt",
      "text/plain",
      randomBytes(32),
      ADDRESS,
      { auth: UPLOAD_AUTH }
    );

    await deleteCloudFileRemote(file, ADDRESS, async (cids) => ({ signature: "0xsig", message: "VaultKeepR Cloud Delete:" + LOWERED + ":" + cids.slice().sort().join(",") }));

    const bodies = deletedBodies();
    expect(bodies).toHaveLength(file.fragments.length);
    expect(bodies.map((body) => body.cids)).toEqual(file.fragments.map((cid) => [cid]));
    expect(bodies.every((body) => body.walletAddress === LOWERED)).toBe(true);
    expect(deletedCids).toEqual(file.fragments);
    expect(file.fragments.every((cid) => !fragmentStore.has(cid))).toBe(true);
  });

  it("keeps deleting remaining fragments when one fragment deletion fails", async () => {
    const { file } = await encryptAndUploadCloudFile(
      randomBytes(2048),
      "notes.txt",
      "text/plain",
      randomBytes(32),
      ADDRESS,
      { auth: UPLOAD_AUTH }
    );
    failingDeleteCids = new Set<string>([file.fragments[1]]);

    await expect(deleteCloudFileRemote(file, ADDRESS, async (cids) => ({ signature: "0xsig", message: "VaultKeepR Cloud Delete:" + LOWERED + ":" + cids.slice().sort().join(",") }))).resolves.toBeUndefined();

    expect(deletedBodies()).toHaveLength(file.fragments.length);
    expect(deletedCids).toEqual(file.fragments.filter((cid) => cid !== file.fragments[1]));
  });
});

describe("deleteCloudFileAndDetach", () => {
  it("deletes fragments remotely and drops the record from the vault", async () => {
    const vault = createEmptyVault();
    const { file, vault: registered } = await encryptAndUploadCloudFile(
      randomBytes(2048),
      "notes.txt",
      "text/plain",
      randomBytes(32),
      ADDRESS,
      { vault, auth: UPLOAD_AUTH }
    );

    const detached = await deleteCloudFileAndDetach(registered!, file, ADDRESS, async (cids) => ({ signature: "0xsig", message: "VaultKeepR Cloud Delete:" + LOWERED + ":" + cids.slice().sort().join(",") }));

    expect(detached.cloudFiles).toHaveLength(0);
    expect(detached.cloudQuotaUsed).toBe(0);
    expect(deletedBodies()).toHaveLength(file.fragments.length);
  });
});
