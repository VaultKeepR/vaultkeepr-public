import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(),
  setIpfsGateways: vi.fn()
}));
vi.mock("@vaultkeepr/sync", () => ({
  toVault: vi.fn(),
  detectPayloadFormat: vi.fn(),
  importBinary: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));
vi.mock("@vaultkeepr/wallet-messages", () => ({
  formatAutosaveDelegationMessage: vi.fn()
}));
vi.mock("@automerge/automerge", () => ({
  initAutomergeAsync: vi.fn()
}));
vi.mock("../../background-src/vault-sync.js", async () => {
  const actual = await vi.importActual<typeof import("../../background-src/vault-sync.js")>(
    "../../background-src/vault-sync.js"
  );
  return {
    ...actual,
    performExtensionIpfsAutosave: vi.fn().mockResolvedValue({ ok: true, skipped: true }),
    fetchCidFromApi: vi.fn().mockResolvedValue(null),
    pollCidAndSyncFromTab: vi.fn().mockResolvedValue(undefined),
    uploadToIpfsViaApi: vi.fn().mockResolvedValue({ ok: true, cid: "fake-cid" }),
    scheduleIpfsUpload: vi.fn()
  };
});

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { getVaultEntries } from "../../background-src/storage.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";

let mock: MockChrome;
type Handler = (message: any, sender: any, sendResponse: (response?: any) => void) => any;
let handlers: Handler[] = [];

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation((fn: Handler) => handlers.push(fn));
});

function dispatch(message: any): Promise<any> {
  return new Promise((resolve) => {
    const handler = handlers[0];
    expect(handler).toBeDefined();
    handler(message, { id: "test-sender" }, (response?: any) => resolve(response));
  });
}

describe("extension restart state (chrome.storage.session wiped)", () => {
  it("reports a wiped session as locked, never as an empty unlocked vault", async () => {
    await mock.storage.session.clear();
    expect(await getVaultEntries()).toMatchObject({ entries: [], locked: true });

    await mock.storage.session.set({ vaultEntries: [], vaultLocked: false });
    expect(await getVaultEntries()).toMatchObject({ entries: [], locked: false });

    const entry = { id: "e1", url: "https://example.com", username: "u", password: "p" };
    await mock.storage.session.set({ vaultEntries: [entry], vaultLocked: false });
    const unlocked = await getVaultEntries();
    expect(unlocked.locked).toBe(false);
    expect(unlocked.entries).toEqual([entry]);
  });

  it.each(["SAVE_ENTRY", "UPDATE_ENTRY", "DELETE_ENTRY"])(
    "refuses %s when the session has been wiped instead of writing an ephemeral entry",
    async (type) => {
      setupMessageHandlers();
      await mock.storage.session.clear();
      const response = await dispatch({
        type,
        data: { id: "e1", url: "https://example.com", username: "u", password: "p" }
      });
      expect(response).toEqual({ ok: false, error: "vault-locked", savedLocal: false });
      expect(mock.storage.session._store.vaultEntries).toBeUndefined();
      expect(mock.storage.local._store.vaultKeeperPendingOps).toBeUndefined();
      expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();
    }
  );

  it("GET_VAULT_ENTRIES responds locked after the session was wiped", async () => {
    setupMessageHandlers();
    await mock.storage.session.clear();
    const response = await dispatch({ type: "GET_VAULT_ENTRIES" });
    expect(response).toMatchObject({ entries: [], locked: true });
  });

  it("keeps normal save behavior while the session is unlocked", async () => {
    setupMessageHandlers();
    await mock.storage.session.set({
      vaultEntries: [{ id: "seed", url: "https://seed.example", username: "u", password: "p" }],
      vaultLocked: false
    });
    const response = await dispatch({
      type: "SAVE_ENTRY",
      data: { id: "new", url: "https://new.example", username: "n", password: "q" }
    });
    expect(response?.ok).toBe(true);
    const session = await mock.storage.session.get("vaultEntries");
    expect((session.vaultEntries as any[]).map((entry) => entry.id)).toContain("new");
  });
});
