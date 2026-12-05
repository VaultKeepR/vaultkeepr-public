import { describe, it, expect, vi, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

// « Last vault CID » doit afficher le CID connu, même sans envoi depuis la mise à jour.

vi.mock("../../background-src/vault-sync.js", () => ({
  performExtensionIpfsAutosave: vi.fn(),
  fetchVaultFromIpfs: vi.fn(),
  diagnoseRemoteVault: vi.fn(),
  pollCidAndSyncFromTab: vi.fn(),
  startAutoSyncAlarm: vi.fn(),
}));

const UPLOAD = "vaultKeeperLastUploadStatus";
const SYNC = "vaultKeeperStorachaSync";
let mock: MockChrome;

async function askStatus(): Promise<unknown> {
  const { registerSyncHandlers } = await import("../../background-src/messaging/sync.js");
  const dispatch = new Map<string, (m: unknown, s: unknown, send: (r: unknown) => void) => unknown>();
  registerSyncHandlers(dispatch as any, { STORACHA_SYNC_KEY: SYNC, UPLOAD_STATUS_KEY: UPLOAD, EXTENSION_BACKUP_KEY: "x" });
  const handler = dispatch.get("GET_LAST_UPLOAD_STATUS")!;
  return new Promise((resolve) => {
    handler({ type: "GET_LAST_UPLOAD_STATUS" }, {}, resolve);
  });
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  vi.resetModules();
});

describe("GET_LAST_UPLOAD_STATUS", () => {
  it("renvoie le dernier envoi réussi", async () => {
    mock.storage.local._store[UPLOAD] = { ok: true, cid: "QmEnvoi", error: null, ts: 1 };
    expect(await askStatus()).toMatchObject({ cid: "QmEnvoi" });
  });

  it("sans envoi enregistré, renvoie le CID connu de la synchro", async () => {
    mock.storage.local._store[SYNC] = { vaultCid: "QmSync", address: "0xabc" };
    expect(await askStatus()).toMatchObject({ ok: true, cid: "QmSync" });
  });

  it("après un échec sans CID, renvoie le CID connu de la synchro", async () => {
    mock.storage.local._store[UPLOAD] = { ok: false, cid: null, error: "réseau", ts: 2 };
    mock.storage.local._store[SYNC] = { vaultCid: "QmSync", address: "0xabc" };
    expect(await askStatus()).toMatchObject({ cid: "QmSync" });
  });

  it("sans rien à afficher, renvoie null", async () => {
    expect(await askStatus()).toBeNull();
  });
});
