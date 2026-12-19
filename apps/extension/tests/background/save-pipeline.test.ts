









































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
  const actual = await vi.importActual<
    typeof import("../../background-src/vault-sync.js")>(
    "../../background-src/vault-sync.js");
  return {
    ...actual,
    performExtensionIpfsAutosave: vi.fn().mockResolvedValue({ ok: true, skipped: true }),
    fetchCidFromApi: vi.fn().mockResolvedValue(null),
    pollCidAndSyncFromTab: vi.fn().mockResolvedValue(undefined),
    uploadToIpfsViaApi: vi.fn().mockResolvedValue({ ok: true, cid: "fake-cid" })
  };
});

import {
  installChromeMock,
  resetChromeMock,
  type MockChrome } from
"../helpers/chrome-mock.js";
import { setCachedPassword } from "../../background-src/storage.js";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import {
  initializeVaultSync,
  saveLocalBackup } from
"../../background-src/vault-sync.js";
import {
  importEncryptedVault,
  isEncryptedExport } from
"@vaultkeepr/core";

let mock: MockChrome;
type MessageHandler = (
message: any,
sender: any,
sendResponse: (response?: any) => void)
=> boolean | void;

let handlers: MessageHandler[] = [];
let alarmListeners: Array<(alarm: {name: string;}) => void> = [];

beforeEach(() => {
  vi.useFakeTimers();
  mock = installChromeMock();
  resetChromeMock(mock);
  handlers = [];
  alarmListeners = [];

  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation(
    (fn: MessageHandler) => handlers.push(fn)
  );

  (mock.alarms.onAlarm.addListener as ReturnType<typeof vi.fn>).mockImplementation(
    (fn: (alarm: {name: string;}) => void) => alarmListeners.push(fn)
  );
});

afterEach(() => {



  vi.clearAllTimers();
  vi.useRealTimers();



  vi.resetModules();
});


async function dispatchMessage(message: any): Promise<any> {




  // the dispatcher is the first onMessage listener setupMessageHandlers registers
  const handler = handlers[0];
  expect(handler).toBeDefined();
  return new Promise((resolve) => {
    handler(message, { id: "test-sender" }, (response?: any) => resolve(response));
  });
}







async function seedLocalBackup(entries: any[], password: string) {
  await saveLocalBackup(entries, password);



  vi.clearAllTimers();
}

describe("SAVE_ENTRY / ADD_ENTRY / UPDATE_ENTRY / DELETE_ENTRY → local backup", () => {





  it("SAVE_ENTRY writes the encrypted vault blob to chrome.storage.local IMMEDIATELY (no debounce)", { timeout: 20000 }, async () => {
    setCachedPassword("test-pw-123");
    await mock.storage.session.set({
      vaultEntries: [
      { id: "seed-1", url: "https://example.com", username: "alice", password: "p1" }]

    });

    setupMessageHandlers();

    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);




    const response = await dispatchMessage({
      type: "SAVE_ENTRY",
      data: { id: "new-1", url: "https://new.com", username: "bob", password: "p2" }
    });
    expect(response).toEqual({ ok: true, savedLocal: true });

    const stored = mock.storage.local._store.vaultKeeperExtensionBackup;
    expect(typeof stored).toBe("string");
    expect(isEncryptedExport(stored as string)).toBe(true);

    const { vault } = await importEncryptedVault(stored as string, "test-pw-123");

    const urls = vault.entries.map((e: any) => e.url).sort();
    expect(urls).toContain("https://example.com");
    expect(urls).toContain("https://new.com");
  });

  it("UPDATE_ENTRY writes the encrypted vault blob IMMEDIATELY", { timeout: 20000 }, async () => {
    setCachedPassword("update-pw");
    await mock.storage.session.set({
      vaultEntries: [
      {
        id: "upd-1", url: "https://update.com", username: "old", password: "old-pw",
        notes: "old note", totpSecret: "test-totp", customGroup: "old group",
        passwordMaxAgeDays: 30, passwordChangedAt: 1000
      }]

    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({
      type: "UPDATE_ENTRY",
      data: {
        id: "upd-1", url: "https://update.com", username: "new", password: "new-pw",
        notes: null, customGroup: null, passwordChangedAt: null
      }
    });
    expect(response).toEqual({ ok: true, savedLocal: true });

    const stored = mock.storage.local._store.vaultKeeperExtensionBackup;
    expect(typeof stored).toBe("string");
    const { vault } = await importEncryptedVault(stored as string, "update-pw");
    const entry = vault.entries.find((e: any) => e.id === "upd-1");
    expect(entry?.username).toBe("new");
    expect(entry?.password).toBe("new-pw");
    const [sessionEntry] = (await mock.storage.session.get("vaultEntries")).vaultEntries;
    for (const field of ["notes", "customGroup", "passwordMaxAgeDays", "passwordChangedAt"]) {
      expect(sessionEntry).not.toHaveProperty(field);
      expect(entry).not.toHaveProperty(field);
    }
    expect(sessionEntry.totpSecret).toBe("test-totp");
    expect(entry?.totpSecret).toBe("test-totp");
  });

  it("DELETE_ENTRY removes the entry from the IMMEDIATELY written encrypted vault blob", { timeout: 20000 }, async () => {
    setCachedPassword("delete-pw");
    await mock.storage.session.set({
      vaultEntries: [
      { id: "del-1", url: "https://a.com", username: "a", password: "p" },
      { id: "del-2", url: "https://b.com", username: "b", password: "p" }]

    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({
      type: "DELETE_ENTRY",
      data: { id: "del-1" }
    });
    expect(response).toEqual({ ok: true, savedLocal: true });

    const stored = mock.storage.local._store.vaultKeeperExtensionBackup;
    expect(typeof stored).toBe("string");
    const { vault } = await importEncryptedVault(stored as string, "delete-pw");
    expect(vault.entries.find((e: any) => e.id === "del-1")).toBeUndefined();
    expect(vault.entries.find((e: any) => e.id === "del-2")).toBeDefined();
  });

  it("does NOT write a backup if the cached password is empty (locked state)", async () => {
    setCachedPassword(null);
    await mock.storage.session.set({
      vaultEntries: [{ id: "x", url: "https://x.com", username: "x", password: "p" }]
    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);





    const response = await dispatchMessage({
      type: "SAVE_ENTRY",
      data: { id: "y", url: "https://y.com", username: "y", password: "p" }
    });



    expect(response?.ok).toBe(true);
    expect(mock.storage.local._store.vaultKeeperExtensionBackup).toBeUndefined();
  });

  it("survives an immediate service-worker kill after SAVE_ENTRY (no debounce to lose)", { timeout: 20000 }, async () => {











    setCachedPassword("kill-pw");
    await mock.storage.session.set({
      vaultEntries: [
      { id: "kill-seed", url: "https://kill-seed.com", username: "u", password: "p" }]

    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({
      type: "SAVE_ENTRY",
      data: { id: "kill-new", url: "https://kill-new.com", username: "n", password: "p" }
    });
    expect(response).toEqual({ ok: true, savedLocal: true });




    await mock.storage.session.clear();
    const stored = mock.storage.local._store.vaultKeeperExtensionBackup;
    expect(typeof stored).toBe("string");




    const restoreResponse = await new Promise<any>((resolve) => {
      const handler = handlers[0];
      handler(
        { type: "RESTORE_FROM_BACKUP", password: "kill-pw" },
        { id: "test-sender" },
        (r: any) => resolve(r)
      );
    });
    expect(restoreResponse?.ok).toBe(true);
    const restoredUrls = (restoreResponse.entries as any[]).map((e: any) => e.url).sort();
    expect(restoredUrls).toContain("https://kill-seed.com");
    expect(restoredUrls).toContain("https://kill-new.com");
  });
});




















describe("PRF cache (passkey biometric) update on save", () => {
  it("updates vaultKeeperPrfCachedEntries on SAVE_ENTRY when the PRF cache already exists", { timeout: 20000 }, async () => {
    setCachedPassword("prf-pw");
    await mock.storage.session.set({
      vaultEntries: [
      { id: "prf-seed", url: "https://prf-seed.com", username: "u", password: "p" }]

    });


    await mock.storage.local.set({
      vaultKeeperPrfCachedEntries: [
      { id: "prf-seed", url: "https://prf-seed.com", username: "u", password: "p" }],

      vaultKeeperPrfCachedPassword: "encrypted-blob-pretending-to-be-aes-gcm"
    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({
      type: "SAVE_ENTRY",
      data: { id: "prf-new", url: "https://prf-new.com", username: "n", password: "p" }
    });
    expect(response).toEqual({ ok: true, savedLocal: true });





    const cached = (await mock.storage.local.get(
      "vaultKeeperPrfCachedEntries"
    ))?.vaultKeeperPrfCachedEntries as any[];
    const urls = cached.map((e) => e.url).sort();
    expect(urls).toContain("https://prf-seed.com");
    expect(urls).toContain("https://prf-new.com");





    expect(
      (await mock.storage.local.get("vaultKeeperPrfCachedPassword"))?.
      vaultKeeperPrfCachedPassword
    ).toBe("encrypted-blob-pretending-to-be-aes-gcm");
  });

  it("is a no-op when the user hasn't enrolled a passkey (no PRF cache yet)", async () => {
    setCachedPassword("no-prf-pw");
    await mock.storage.session.set({
      vaultEntries: [
      { id: "no-prf", url: "https://no-prf.com", username: "u", password: "p" }]

    });



    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({
      type: "SAVE_ENTRY",
      data: { id: "x", url: "https://x.com", username: "x", password: "p" }
    });
    expect(response).toEqual({ ok: true, savedLocal: true });



    expect(
      (await mock.storage.local.get("vaultKeeperPrfCachedEntries"))?.
      vaultKeeperPrfCachedEntries
    ).toBeUndefined();
  });
});




















describe("durable backup alarm (safety net for paths that bypass the in-handler write)", () => {
  it("schedules a vk-vault-backup alarm on every save", async () => {
    setCachedPassword("alarm-pw");
    await mock.storage.session.set({
      vaultEntries: [{ id: "s", url: "https://s.com", username: "s", password: "p" }]
    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    dispatchMessage({
      type: "SAVE_ENTRY",
      data: { id: "n", url: "https://n.com", username: "n", password: "p" }
    });
    await vi.advanceTimersByTimeAsync(0);






    const calls = (mock.alarms.create as ReturnType<typeof vi.fn>).mock.calls;
    const backupCall = calls.find((c) => c[0] === "vk-vault-backup");
    expect(backupCall).toBeTruthy();
    expect(backupCall?.[1]?.delayInMinutes).toBeGreaterThanOrEqual(0.5);
  });

  it("the alarm callback is a safe no-op when the session is wiped (immediate write is the primary path)", { timeout: 20000 }, async () => {
    setCachedPassword("alarm-pw-2");
    await mock.storage.session.set({
      vaultEntries: [{ id: "seed", url: "https://seed.com", username: "seed", password: "p" }]
    });





    initializeVaultSync();
    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    dispatchMessage({
      type: "ADD_ENTRY",
      data: { id: "added", url: "https://added.com", username: "added", password: "p" }
    });
    await vi.advanceTimersByTimeAsync(0);





    expect(typeof mock.storage.local._store.vaultKeeperExtensionBackup).toBe("string");





    await mock.storage.session.clear();
    expect(alarmListeners.length).toBeGreaterThan(0);
    const alarmListener = alarmListeners[alarmListeners.length - 1];
    await alarmListener({ name: "vk-vault-backup" });
    for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(0);


    const stored = mock.storage.local._store.vaultKeeperExtensionBackup;
    expect(typeof stored).toBe("string");
    const { vault } = await importEncryptedVault(stored as string, "alarm-pw-2");
    const urls = vault.entries.map((e: any) => e.url).sort();
    expect(urls).toContain("https://seed.com");
    expect(urls).toContain("https://added.com");
  });
});










describe("auto-restore from local backup (session rehydration)", () => {
  it("GET_VAULT_ENTRIES auto-restores entries from the encrypted local backup when session is empty", { timeout: 20000 }, async () => {



    await seedLocalBackup(
      [
      {
        id: "restored-1",
        url: "https://restored.com",
        username: "u",
        password: "p"
      }],

      "restore-pw"
    );
    expect(typeof mock.storage.local._store.vaultKeeperExtensionBackup).toBe("string");




    setCachedPassword("restore-pw");

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);


    const response = await dispatchMessage({ type: "GET_VAULT_ENTRIES" });

    expect(response?.entries).toBeDefined();
    const urls = (response.entries as any[]).map((e) => e.url);
    expect(urls).toContain("https://restored.com");



    const sessionEntries = await mock.storage.session.get("vaultEntries");
    expect((sessionEntries.vaultEntries as any[]).length).toBeGreaterThan(0);
    const flag = await mock.storage.session.get("vkAutoRestoreAttempted");
    expect(flag.vkAutoRestoreAttempted).toBe(true);
  });

  it("does NOT auto-restore if the session is already populated", async () => {
    setCachedPassword("no-restore-pw");

    await mock.storage.session.set({
      vaultEntries: [
      { id: "sess", url: "https://sess.com", username: "sess", password: "p" }]

    });
    await seedLocalBackup(
      [
      { id: "local", url: "https://local.com", username: "local", password: "p" }],

      "no-restore-pw"
    );

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({ type: "GET_VAULT_ENTRIES" });
    const urls = (response.entries as any[]).map((e) => e.url);

    expect(urls).toContain("https://sess.com");
    expect(urls).not.toContain("https://local.com");
  });

  it("does NOT auto-restore if the cached password is missing", async () => {

    await seedLocalBackup(
      [
      { id: "x", url: "https://x.com", username: "x", password: "p" }],

      "any-pw"
    );
    setCachedPassword(null);

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({ type: "GET_VAULT_ENTRIES" });
    expect(response.entries).toEqual([]);
  });

  it("does NOT auto-restore if the local backup is missing", async () => {
    setCachedPassword("any-pw");


    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 10; i++) await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({ type: "GET_VAULT_ENTRIES" });
    expect(response.entries).toEqual([]);
  });
});

describe("GET_HAS_LOCAL_BACKUP response shape", () => {
  it("returns { hasBackup: true } when the encrypted blob exists", async () => {
    setCachedPassword("any-pw");
    await mock.storage.local.set({
      vaultKeeperExtensionBackup: "blob-already-set"
    });

    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({ type: "GET_HAS_LOCAL_BACKUP" });
    expect(response).toEqual({ hasBackup: true });
  });

  it("returns { hasBackup: false } when the encrypted blob is missing", async () => {
    setupMessageHandlers();
    await vi.advanceTimersByTimeAsync(0);

    const response = await dispatchMessage({ type: "GET_HAS_LOCAL_BACKUP" });
    expect(response).toEqual({ hasBackup: false });
  });
});








































describe("IPFS upload debounce (cross-platform alignment = 5000ms)", () => {
  it("scheduleIpfsUpload schedules a 5000ms setTimeout", async () => {





    const realSetTimeout = globalThis.setTimeout;
    const setTimeoutSpy = vi.fn((...args: Parameters<typeof setTimeout>) =>
    realSetTimeout(...args)
    );
    globalThis.setTimeout = setTimeoutSpy as unknown as typeof setTimeout;
    try {
      const { scheduleIpfsUpload } = await import(
        "../../background-src/vault-sync.js"
      );
      scheduleIpfsUpload();




      const callsWith5000 = setTimeoutSpy.mock.calls.filter(
        (c) => c[1] === 5000
      );
      expect(callsWith5000.length).toBeGreaterThan(0);
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }
  });
});
