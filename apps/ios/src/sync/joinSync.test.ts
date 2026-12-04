import {describe, it, expect, vi} from "vitest";
import {syncVaultBeforeCode, type JoinSyncPorts} from "./joinSync";

const ADDR = "0x3B32000000000000000000000000000000000321";

function ports(over: Partial<JoinSyncPorts> = {}): {p: JoinSyncPorts; calls: string[]} {
  const calls: string[] = [];
  const p: JoinSyncPorts = {
    canProve: vi.fn(async () => { calls.push("proof"); return true; }),
    remoteCid: vi.fn(async () => { calls.push("remoteCid"); return "cid-old"; }),
    remoteUpdatedAt: vi.fn(async () => { calls.push("remoteUpdatedAt"); return 100; }),
    remoteDecrypts: vi.fn(async () => { calls.push("remoteDecrypts"); return true; }),
    lastKnownUpdatedAt: vi.fn(async () => { calls.push("lastKnown"); return 100; }),
    encryptVault: vi.fn(async () => { calls.push("encrypt"); return JSON.stringify({updatedAt: 200}); }),
    payloadUpdatedAt: (payload: string) => (JSON.parse(payload) as {updatedAt: number}).updatedAt,
    upload: vi.fn(async () => { calls.push("upload"); return "cid-new"; }),
    publish: vi.fn(async () => { calls.push("publish"); return true; }),
    storeCid: vi.fn(async () => { calls.push("storeCid"); }),
    storeUpdatedAt: vi.fn(async () => { calls.push("storeUpdatedAt"); }),
    ...over,
  };
  return {p, calls};
}

describe("iOS sync before a join code", () => {
  it("writes nothing without an unlock delegation", async () => {
    const {p, calls} = ports({canProve: async () => false});
    expect(await syncVaultBeforeCode(ADDR, p)).toEqual({ok: false, error: "no_delegation"});
    expect(calls).toEqual([]);
  });

  it("writes nothing when the remote vault cannot be read", async () => {
    const {p, calls} = ports({remoteUpdatedAt: async () => { throw new Error("gateway down"); }});
    expect(await syncVaultBeforeCode(ADDR, p)).toEqual({ok: false, error: "remote_unreadable"});
    expect(calls).not.toContain("upload");
    expect(calls).not.toContain("publish");
  });

  it("writes nothing when the remote vault is newer than the last version this device knows", async () => {
    const {p, calls} = ports({remoteUpdatedAt: async () => 300, lastKnownUpdatedAt: async () => 100});
    expect(await syncVaultBeforeCode(ADDR, p)).toEqual({ok: false, error: "remote_newer"});
    expect(calls).not.toContain("upload");
    expect(calls).not.toContain("publish");
  });

  it("reads the remote before it uploads, then publishes the pointer after the upload", async () => {
    const {p, calls} = ports();
    expect(await syncVaultBeforeCode(ADDR, p)).toEqual({ok: true});
    const order = ["proof", "remoteCid", "remoteUpdatedAt", "lastKnown", "remoteDecrypts", "encrypt", "upload", "publish", "storeCid", "storeUpdatedAt"];
    expect(calls).toEqual(order);
  });

  it("creates the first remote version when no pointer exists yet", async () => {
    const {p, calls} = ports({remoteCid: async () => null});
    expect(await syncVaultBeforeCode(ADDR, p)).toEqual({ok: true});
    expect(calls).toContain("upload");
    expect(calls).toContain("publish");
  });

  it("does not store the new version when the pointer publish fails", async () => {
    const {p, calls} = ports({publish: async () => false});
    expect(await syncVaultBeforeCode(ADDR, p)).toEqual({ok: false, error: "publish_failed"});
    expect(calls).not.toContain("storeCid");
    expect(calls).not.toContain("storeUpdatedAt");
  });
});

describe("syncVaultBeforeCode: password check before any write", () => {
  it("stops before encrypting or uploading when the password cannot open the current remote version", async () => {
    const {p, calls} = ports({remoteDecrypts: async () => false});
    const r = await syncVaultBeforeCode(ADDR, p);
    expect(r).toEqual({ok: false, error: "wrong_password"});
    expect(calls).not.toContain("encrypt");
    expect(calls).not.toContain("upload");
    expect(calls).not.toContain("publish");
  });

  it("maps a failing decrypt check to remote_unreadable and writes nothing", async () => {
    const {p, calls} = ports({remoteDecrypts: async () => { throw new Error("gateway down"); }});
    const r = await syncVaultBeforeCode(ADDR, p);
    expect(r).toEqual({ok: false, error: "remote_unreadable"});
    expect(calls).not.toContain("upload");
  });
});
