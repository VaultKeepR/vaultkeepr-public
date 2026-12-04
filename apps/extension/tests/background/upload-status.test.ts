import { describe, it, expect, vi, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

// Le CID du dernier envoi doit être enregistré pour Réglages, sans notification système.

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  vi.resetModules();
});

describe("recordUploadStatus", () => {
  it("enregistre le CID du dernier envoi réussi", async () => {
    const nav = await import("../../background-src/navigation.js");
    nav.recordUploadStatus({ ok: true, cid: "bafy-test-cid" });
    expect(mock.storage.local._store.vaultKeeperLastUploadStatus).toMatchObject({ ok: true, cid: "bafy-test-cid" });
  });

  it("enregistre l'erreur d'un envoi raté, sans CID", async () => {
    const nav = await import("../../background-src/navigation.js");
    nav.recordUploadStatus({ ok: false, error: "réseau" });
    expect(mock.storage.local._store.vaultKeeperLastUploadStatus).toMatchObject({ ok: false, cid: null, error: "réseau" });
  });

  it("ne crée aucune notification système", async () => {
    const create = vi.fn();
    (globalThis as any).chrome.notifications = { create };
    const nav = await import("../../background-src/navigation.js");
    nav.recordUploadStatus({ ok: true, cid: "bafy-test-cid" });
    expect(create).not.toHaveBeenCalled();
  });
});
