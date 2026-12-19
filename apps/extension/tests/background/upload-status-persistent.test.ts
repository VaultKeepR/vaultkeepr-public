import { beforeEach, describe, expect, it, vi } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

const UPLOAD = "vaultKeeperLastUploadStatus";
let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  vi.resetModules();
});

describe("persistent automatic backup status", () => {
  it("persists pending, saved and failed states with the exact state label", async () => {
    const nav = await import("../../background-src/navigation.js");

    nav.recordUploadStatus({ state: "pending", ok: false, error: null });
    expect(mock.storage.local._store[UPLOAD]).toMatchObject({ state: "pending", ok: false, error: null });

    nav.recordUploadStatus({ ok: true, cid: "bafy-saved" });
    expect(mock.storage.local._store[UPLOAD]).toMatchObject({ state: "saved", ok: true, cid: "bafy-saved" });

    nav.recordUploadStatus({ ok: false, error: "boom" });
    expect(mock.storage.local._store[UPLOAD]).toMatchObject({ state: "failed", ok: false, error: "boom", cid: null });
  });
});
