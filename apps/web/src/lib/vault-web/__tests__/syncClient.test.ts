import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { publishVaultSync, fetchRemoteVaultCid, downloadRemoteVault, SYNC_UPLOAD_TIMEOUT_MS } from "../syncClient";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("publishVaultSync", () => {
  it("POSTs the v3 payload with wallet auth and returns the cid", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ cid: "bafyabc", updatedAt: 123 }), { status: 200 })
    );
    const result = await publishVaultSync('{"ciphertext":"aa"}', "0xAbC0000000000000000000000000000000000001", {
      signature: "0xsig",
      message: "VaultKeepR:0xAbC0000000000000000000000000000000000001"
    });
    expect(result.cid).toBe("bafyabc");
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.encryptedPayload).toBe('{"ciphertext":"aa"}');
    expect(body.walletAddress).toBe("0xabc0000000000000000000000000000000000001");
    expect(body.signature).toBe("0xsig");
    expect(body.message).toContain("VaultKeepR:");
  });

  it("falls back to Date.now when the publish response updatedAt is null or missing", async () => {
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(456);
    (globalThis.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(new Response(JSON.stringify({ cid: "bafy1", updatedAt: null }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ cid: "bafy2" }), { status: 200 }));
    const first = await publishVaultSync("x", "0xAbC0000000000000000000000000000000000001", { signature: "s", message: "m" });
    const second = await publishVaultSync("x", "0xAbC0000000000000000000000000000000000001", { signature: "s", message: "m" });
    nowSpy.mockRestore();
    expect(first.updatedAt).toBe(456);
    expect(second.updatedAt).toBe(456);
  });

  it("maps 429 to a thrown error", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(publishVaultSync("x", "0xAbC0000000000000000000000000000000000001", { signature: "s", message: "m" })).rejects.toThrow();
  });

  it("rejects a blocked upload request after the timeout", async () => {
    vi.useFakeTimers();
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise(() => {}));
    const pending = expect(
      publishVaultSync("{}", "0xabc", { signature: "0xsig", message: "msg" })
    ).rejects.toThrow("sync-upload-timeout");
    await vi.advanceTimersByTimeAsync(SYNC_UPLOAD_TIMEOUT_MS + 1);
    await pending;
  });
});

describe("fetchRemoteVaultCid", () => {
  it("returns null cid when the registry is empty", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ cid: null, updatedAt: null }), { status: 200 })
    );
    const result = await fetchRemoteVaultCid("0xAbC0000000000000000000000000000000000001", {
      signature: "s",
      message: "m"
    });
    expect(result.cid).toBeNull();
  });

  it("returns the cid and lowercases the wallet param", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ cid: "bafyxyz", updatedAt: 9 }), { status: 200 })
    );
    const result = await fetchRemoteVaultCid("0xAbC0000000000000000000000000000000000001", { signature: "s", message: "m" });
    expect(result.cid).toBe("bafyxyz");
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toContain("wallet=0xabc0000000000000000000000000000000000001");
  });
});

describe("downloadRemoteVault", () => {
  it("fetches the payload through the storage proxy", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response('{"ciphertext":"bb"}', { status: 200 })
    );
    const raw = await downloadRemoteVault("bafyabc");
    expect(raw).toBe('{"ciphertext":"bb"}');
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/storage/get?id=bafyabc");
  });
});
