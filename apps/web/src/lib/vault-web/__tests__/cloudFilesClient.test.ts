import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { uploadCloudFragment, downloadCloudFragment, deleteCloudFragment } from "../cloudFilesClient";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("uploadCloudFragment", () => {
  it("POSTs the hex fragment with the lowercased wallet and returns the cid", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ cid: "vault-keep-r-abc123", updatedAt: 123 }), { status: 200 })
    );
    const result = await uploadCloudFragment("deadbeef", "0xAbC0000000000000000000000000000000000001", { signature: "0xsig", message: "VaultKeepR Cloud Upload:0xabc0000000000000000000000000000000000001" });
    expect(result).toEqual({ cid: "vault-keep-r-abc123", updatedAt: 123 });
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/cloud/upload");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body);
    expect(body.encryptedPayload).toBe("deadbeef");
    expect(body.walletAddress).toBe("0xabc0000000000000000000000000000000000001");
  });

  it("maps 429 to cloud-upload-failed-429", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(
      uploadCloudFragment("deadbeef", "0xAbC0000000000000000000000000000000000001", { signature: "0xsig", message: "VaultKeepR Cloud Upload:0xabc0000000000000000000000000000000000001" })
    ).rejects.toThrow("cloud-upload-failed-429");
  });

  it("maps 500 to cloud-upload-failed-500", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(
      uploadCloudFragment("deadbeef", "0xAbC0000000000000000000000000000000000001", { signature: "0xsig", message: "VaultKeepR Cloud Upload:0xabc0000000000000000000000000000000000001" })
    ).rejects.toThrow("cloud-upload-failed-500");
  });
});

describe("downloadCloudFragment", () => {
  it("GETs the cid with a lowercased wallet param and returns the raw hex body", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response("deadbeefcafe", { status: 200 })
    );
    const raw = await downloadCloudFragment("vault-keep-r-abc123", "0xAbC0000000000000000000000000000000000001");
    expect(raw).toBe("deadbeefcafe");
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(init).toBeUndefined();
    expect(url).toBe("/api/cloud/download?cid=vault-keep-r-abc123&wallet=0xabc0000000000000000000000000000000000001");
  });

  it("omits the wallet param when no address is given", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response("00ff10", { status: 200 })
    );
    const raw = await downloadCloudFragment("vault-keep-r-abc123");
    expect(raw).toBe("00ff10");
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/cloud/download?cid=vault-keep-r-abc123");
  });

  it("maps 400 to cloud-download-failed-400", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 400 }));
    await expect(downloadCloudFragment("vault-keep-r-abc123")).rejects.toThrow("cloud-download-failed-400");
  });

  it("maps 429 to cloud-download-failed-429", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(downloadCloudFragment("vault-keep-r-abc123")).rejects.toThrow("cloud-download-failed-429");
  });
});

describe("deleteCloudFragment", () => {
  it("POSTs the cids array with the lowercased wallet and resolves on success", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, deleted: 1 }), { status: 200 })
    );
    await deleteCloudFragment("vault-keep-r-abc123", "0xAbC0000000000000000000000000000000000001", { signature: "0xsig", message: "VaultKeepR Cloud Delete:0xabc0000000000000000000000000000000000001:vault-keep-r-abc123" });
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/cloud/delete");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body);
    expect(body.cids).toEqual(["vault-keep-r-abc123"]);
    expect(body.walletAddress).toBe("0xabc0000000000000000000000000000000000001");
  });

  it("maps 500 to cloud-delete-failed-500", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(
      deleteCloudFragment("vault-keep-r-abc123", "0xAbC0000000000000000000000000000000000001", { signature: "0xsig", message: "VaultKeepR Cloud Delete:0xabc0000000000000000000000000000000000001:vault-keep-r-abc123" })
    ).rejects.toThrow("cloud-delete-failed-500");
  });
});
