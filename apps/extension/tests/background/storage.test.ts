import { describe, it, expect, beforeEach } from "vitest";
import {
  getCachedPassword,
  getCachedPasswordAsync,
  setCachedPassword,
  setPersistSession,
  clearPersistedPassword,
  STORAGE_KEYS,
  getPendingOps,
  appendPendingOp,
  clearPendingOps,
  getUnlockDelegationHours,
  getLocal,
  setLocal,
  removeLocal,
  getSession,
  setSession,
  clearSession,
  findStoredLicenseKey,
  findStoredPremiumUntil,
  getStoredSecretKey,
  setSyncConflict,
  getSyncConflict,
  clearSyncConflict,
  getLocalBackupBlob,
  setLocalBackupBlob,
  EXTENSION_BACKUP_KEYS } from
"../../background-src/storage.js";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);



  setCachedPassword(null);
});


describe("getCachedPassword / setCachedPassword", () => {
  it("returns null initially", () => {
    expect(getCachedPassword()).toBeNull();
  });

  it("stores and retrieves password", () => {
    setCachedPassword("my-secret-pwd");
    expect(getCachedPassword()).toBe("my-secret-pwd");
  });

  it("can be cleared", () => {
    setCachedPassword("my-secret-pwd");
    setCachedPassword(null);
    expect(getCachedPassword()).toBeNull();
  });



  it("persists password to chrome.storage.session when enabled", () => {
    setPersistSession(true);
    setCachedPassword("test-pwd");
    expect(mock.storage.session._store.vaultKeeperCachedPassword).toBe(
      "test-pwd"
    );
  });

  it("does NOT persist password to chrome.storage.session when disabled", () => {
    setPersistSession(false);
    setCachedPassword("test-pwd");
    expect(mock.storage.session._store.vaultKeeperCachedPassword).toBeUndefined();
  });

  it("removes password from chrome.storage.session when cleared", () => {
    setPersistSession(true);
    setCachedPassword("test-pwd");
    setCachedPassword(null);
    expect(mock.storage.session._store.vaultKeeperCachedPassword).toBeUndefined();
  });
});







describe("getCachedPasswordAsync — MV3 session re-hydration", () => {
  it("returns the in-memory cached password", async () => {
    setCachedPassword("in-mem-pwd");
    const pwd = await getCachedPasswordAsync();
    expect(pwd).toBe("in-mem-pwd");
  });

  it("re-hydrates from chrome.storage.session after SW restart when enabled", async () => {
    setPersistSession(true);


    mock.storage.session._store.vaultKeeperCachedPassword = "stale-pwd";
    expect(getCachedPassword()).toBeNull();
    const pwd = await getCachedPasswordAsync();
    expect(pwd).toBe("stale-pwd");
  });

  it("re-populates the in-memory cache from session storage when enabled", async () => {
    setPersistSession(true);
    mock.storage.session._store.vaultKeeperCachedPassword = "stale-pwd";
    await getCachedPasswordAsync();
    expect(getCachedPassword()).toBe("stale-pwd");
  });

  it("does NOT re-hydrate from session storage when disabled", async () => {
    setPersistSession(false);
    mock.storage.session._store.vaultKeeperCachedPassword = "stale-pwd";
    expect(getCachedPassword()).toBeNull();
    const pwd = await getCachedPasswordAsync();
    expect(pwd).toBeNull();
  });

  it("clearPersistedPassword removes the session copy", async () => {
    setPersistSession(true);
    setCachedPassword("test-pwd");
    await clearPersistedPassword();
    expect(mock.storage.session._store.vaultKeeperCachedPassword).toBeUndefined();
  });

  it("returns null when neither in-memory nor session has the password", async () => {
    const pwd = await getCachedPasswordAsync();
    expect(pwd).toBeNull();
  });

  it("ignores non-string values in session storage", async () => {
    mock.storage.session._store.vaultKeeperCachedPassword = 12345 as unknown as string;
    const pwd = await getCachedPasswordAsync();
    expect(pwd).toBeNull();
  });

  it("ignores empty strings in session storage", async () => {
    mock.storage.session._store.vaultKeeperCachedPassword = "";
    const pwd = await getCachedPasswordAsync();
    expect(pwd).toBeNull();
  });
});








describe("findStoredLicenseKey — cross-address discovery", () => {
  it("returns the scoped license for the current address", async () => {
    mock.storage.local._store["vaultKeeperLicenseKey_0xabc"] = "LK-scoped";
    const result = await findStoredLicenseKey("0xABC");
    expect(result).toBe("LK-scoped");
  });

  it("falls back to the legacy unscoped global key", async () => {
    mock.storage.local._store["vaultKeeperLicenseKey"] = "LK-legacy";
    const result = await findStoredLicenseKey("0xABC");
    expect(result).toBe("LK-legacy");
  });

  it("falls back to a license stored under a DIFFERENT address (cross-address)", async () => {


    mock.storage.local._store["vaultKeeperLicenseKey_0xold"] = "LK-cross";
    const result = await findStoredLicenseKey("0xNEW");
    expect(result).toBe("LK-cross");
  });

  it("prefers the current address over a cross-address one", async () => {
    mock.storage.local._store["vaultKeeperLicenseKey_0xnew"] = "LK-new";
    mock.storage.local._store["vaultKeeperLicenseKey_0xold"] = "LK-old";
    const result = await findStoredLicenseKey("0xNEW");
    expect(result).toBe("LK-new");
  });

  it("ignores short / non-string values", async () => {
    mock.storage.local._store["vaultKeeperLicenseKey_0xold"] = "abc";
    const result = await findStoredLicenseKey("0xNEW");
    expect(result).toBeNull();
  });

  it("returns null when nothing is stored", async () => {
    const result = await findStoredLicenseKey("0xABC");
    expect(result).toBeNull();
  });
});

describe("findStoredPremiumUntil — cross-address discovery", () => {
  it("returns the scoped premiumUntil for the current address", async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    mock.storage.local._store["vaultKeeperPremiumUntil_0xabc"] = future;
    const { until, key } = await findStoredPremiumUntil("0xABC");
    expect(until).toBe(future);
    expect(key).toBe("vaultKeeperPremiumUntil_0xabc");
  });

  it("falls back to the legacy global premiumUntil", async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    mock.storage.local._store["vaultKeeperPremiumUntil"] = future;
    const { until, key } = await findStoredPremiumUntil("0xABC");
    expect(until).toBe(future);
    expect(key).toBe("vaultKeeperPremiumUntil");
  });

  it("falls back to premiumUntil stored under a DIFFERENT address", async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    mock.storage.local._store["vaultKeeperPremiumUntil_0xold"] = future;
    const { until, key } = await findStoredPremiumUntil("0xNEW");
    expect(until).toBe(future);
    expect(key).toBe("vaultKeeperPremiumUntil_0xold");
  });

  it("returns {until: null, key: null} when nothing is stored", async () => {
    const { until, key } = await findStoredPremiumUntil("0xABC");
    expect(until).toBeNull();
    expect(key).toBeNull();
  });

  it("ignores empty-string values in scoped keys", async () => {
    mock.storage.local._store["vaultKeeperPremiumUntil_0xold"] = "";
    const { until, key } = await findStoredPremiumUntil("0xNEW");
    expect(until).toBeNull();
    expect(key).toBeNull();
  });

  it("returns expired values too (caller decides if they're still valid)", async () => {


    const past = new Date(Date.now() - 86400000).toISOString();
    mock.storage.local._store["vaultKeeperPremiumUntil_0xabc"] = past;
    const { until } = await findStoredPremiumUntil("0xABC");
    expect(until).toBe(past);
  });
});













describe("alias license + premium recovery (cross-address migration)", () => {
  it("discovers license key under a previous address and re-stores under current", async () => {
    mock.storage.local._store["vaultKeeperLicenseKey_0xold"] = "LK-recovered";
    const before = await findStoredLicenseKey("0xNEW");
    expect(before).toBe("LK-recovered");
    expect(mock.storage.local._store["vaultKeeperLicenseKey_0xnew"]).toBeUndefined();


    await mock.storage.local.set({ vaultKeeperLicenseKey_0xnew: before });


    const after = await findStoredLicenseKey("0xNEW");
    expect(after).toBe("LK-recovered");
    expect(mock.storage.local._store["vaultKeeperLicenseKey_0xnew"]).toBe(
      "LK-recovered"
    );
  });

  it("discovers premiumUntil under a previous address and re-stores under current", async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    mock.storage.local._store["vaultKeeperPremiumUntil_0xold"] = future;

    const before = await findStoredPremiumUntil("0xNEW");
    expect(before.until).toBe(future);
    expect(before.key).toBe("vaultKeeperPremiumUntil_0xold");


    await mock.storage.local.set({ vaultKeeperPremiumUntil_0xnew: future });


    const after = await findStoredPremiumUntil("0xNEW");
    expect(after.until).toBe(future);
    expect(after.key).toBe("vaultKeeperPremiumUntil_0xnew");
  });

  it("prefers the current address over a cross-address one when both exist", async () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    mock.storage.local._store["vaultKeeperPremiumUntil_0xnew"] = future;
    mock.storage.local._store["vaultKeeperPremiumUntil_0xold"] = future;
    mock.storage.local._store["vaultKeeperLicenseKey_0xnew"] = "LK-new";
    mock.storage.local._store["vaultKeeperLicenseKey_0xold"] = "LK-old";

    expect(await findStoredPremiumUntil("0xNEW")).toEqual({
      until: future,
      key: "vaultKeeperPremiumUntil_0xnew"
    });
    expect(await findStoredLicenseKey("0xNEW")).toBe("LK-new");
  });
});


describe("STORAGE_KEYS", () => {
  it("has all expected keys", () => {
    expect(STORAGE_KEYS.PENDING_OPS).toBe("vaultKeeperPendingOps");
    expect(STORAGE_KEYS.CUSTOM_FOLDERS).toBe("vaultKeeperCustomFolders");
    expect(STORAGE_KEYS.SECRET_KEY).toBe("vaultKeeperSecretKey");
    expect(STORAGE_KEYS.UNLOCK_DELEGATION).toBe("vaultKeeperUnlockDelegation");
    expect(STORAGE_KEYS.AUTOSAVE_DELEGATION).toBe("vaultKeeperAutosaveDelegation");
  });
});


describe("Pending Ops", () => {
  it("getPendingOps returns empty array initially", async () => {
    const ops = await getPendingOps();
    expect(ops).toEqual([]);
  });

  it("appendPendingOp adds an op", async () => {
    await appendPendingOp("add", { id: "123", url: "example.com" });
    const ops = (await getPendingOps()) as Array<{ type: string; data: { id: string }; ts: number }>;
    expect(ops).toHaveLength(1);
    expect(ops[0].type).toBe("add");
    expect(ops[0].data.id).toBe("123");
    expect(ops[0].ts).toBeGreaterThan(0);
  });

  it("appendPendingOp adds multiple ops", async () => {
    await appendPendingOp("add", { id: "1" });
    await appendPendingOp("delete", { id: "2" });
    await appendPendingOp("update", { id: "3" });
    const ops = (await getPendingOps()) as Array<{ type: string }>;
    expect(ops).toHaveLength(3);
    expect(ops.map((o: any) => o.type)).toEqual(["add", "delete", "update"]);
  });

  it("clearPendingOps empties the list", async () => {
    await appendPendingOp("add", { id: "1" });
    await appendPendingOp("add", { id: "2" });
    await clearPendingOps();
    const ops = await getPendingOps();
    expect(ops).toEqual([]);
  });
});


describe("getUnlockDelegationHours", () => {
  it("returns default 24 hours when not set", async () => {
    const hours = await getUnlockDelegationHours();
    expect(hours).toBe(24);
  });

  it("returns stored valid value (48)", async () => {
    await mock.storage.local.set({ [STORAGE_KEYS.UNLOCK_DELEGATION_HOURS]: 48 });
    const hours = await getUnlockDelegationHours();
    expect(hours).toBe(48);
  });

  it("returns stored valid value (168)", async () => {
    await mock.storage.local.set({ [STORAGE_KEYS.UNLOCK_DELEGATION_HOURS]: "168" });
    const hours = await getUnlockDelegationHours();
    expect(hours).toBe(168);
  });

  it("returns default for invalid values", async () => {
    await mock.storage.local.set({ [STORAGE_KEYS.UNLOCK_DELEGATION_HOURS]: 999 });
    const hours = await getUnlockDelegationHours();
    expect(hours).toBe(24);
  });
});


describe("Generic storage helpers", () => {
  it("setLocal and getLocal", async () => {
    await setLocal("myKey", "myValue");
    const val = await getLocal("myKey");
    expect(val).toBe("myValue");
  });

  it("getLocal returns null for missing key", async () => {
    const val = await getLocal("nonexistent");
    expect(val).toBeNull();
  });

  it("removeLocal deletes a key", async () => {
    await setLocal("toDelete", "value");
    await removeLocal("toDelete");
    const val = await getLocal("toDelete");
    expect(val).toBeNull();
  });

  it("setSession and getSession", async () => {
    await setSession("sessionKey", { data: 42 });
    const val = await getSession("sessionKey");
    expect(val).toEqual({ data: 42 });
  });

  it("getSession returns null for missing key", async () => {
    const val = await getSession("missing");
    expect(val).toBeNull();
  });

  it("clearSession empties session storage", async () => {
    await setSession("a", 1);
    await setSession("b", 2);
    await clearSession();
    const a = await getSession("a");
    const b = await getSession("b");
    expect(a).toBeNull();
    expect(b).toBeNull();
  });
});














describe("getStoredSecretKey — encrypted-at-rest round-trip", () => {
  it("returns null when no secretKey is stored", async () => {
    const sk = await getStoredSecretKey();
    expect(sk).toBeNull();
  });

  it("returns a legacy plain-hex value as-is and migrates it to encrypted", async () => {
    const legacy = "a".repeat(64);
    await mock.storage.local.set({ [STORAGE_KEYS.SECRET_KEY]: legacy });
    const sk = await getStoredSecretKey();
    expect(sk).toBe(legacy);




    const stored = mock.storage.local._store[STORAGE_KEYS.SECRET_KEY];
    expect(typeof stored).toBe("string");
    expect((stored as string).startsWith("{")).toBe(true);
    const second = await getStoredSecretKey();
    expect(second).toBe(legacy);
  });

  it("the popup and the background see the SAME key for the same stored value", async () => {






    const key = "c".repeat(64);

    await mock.storage.local.set({ [STORAGE_KEYS.SECRET_KEY]: key });

    const first = await getStoredSecretKey();
    expect(first).toBe(key);

    const stored = mock.storage.local._store[STORAGE_KEYS.SECRET_KEY];
    expect((stored as string).startsWith("{")).toBe(true);



    const second = await getStoredSecretKey();
    expect(second).toBe(key);
  });
});


describe("getLocalBackupBlob / setLocalBackupBlob — rotation ring", () => {
  it("returns null when no backup exists", async () => {
    expect(await getLocalBackupBlob()).toBeNull();
  });

  it("writes the newest blob to _0 and mirrors the legacy key", async () => {
    await setLocalBackupBlob("blob-A");
    expect(mock.storage.local._store["vaultKeeperExtensionBackup_0"]).toBe("blob-A");
    expect(mock.storage.local._store["vaultKeeperExtensionBackup"]).toBe("blob-A");
    expect(await getLocalBackupBlob()).toBe("blob-A");
  });

  it("shifts the ring on each write (newest = _0)", async () => {
    await setLocalBackupBlob("blob-A");
    await setLocalBackupBlob("blob-B");
    await setLocalBackupBlob("blob-C");
    expect(mock.storage.local._store["vaultKeeperExtensionBackup_0"]).toBe("blob-C");
    expect(mock.storage.local._store["vaultKeeperExtensionBackup_1"]).toBe("blob-B");
    expect(mock.storage.local._store["vaultKeeperExtensionBackup_2"]).toBe("blob-A");
    expect(await getLocalBackupBlob()).toBe("blob-C");
  });

  it("keeps the previous good copy when the newest blob is corrupt/empty", async () => {
    await setLocalBackupBlob("good-A");
    await setLocalBackupBlob("good-B");

    mock.storage.local._store["vaultKeeperExtensionBackup_0"] = "";
    expect(await getLocalBackupBlob()).toBe("good-A");
  });

  it("falls back to the legacy single key when no ring entry exists", async () => {
    await mock.storage.local.set({ vaultKeeperExtensionBackup: "legacy-blob" });
    expect(await getLocalBackupBlob()).toBe("legacy-blob");
  });

  it("exposes the ring keys in order", () => {
    expect(EXTENSION_BACKUP_KEYS).toEqual([
    "vaultKeeperExtensionBackup_0",
    "vaultKeeperExtensionBackup_1",
    "vaultKeeperExtensionBackup_2"]
    );
  });
});


describe("setSyncConflict / getSyncConflict / clearSyncConflict", () => {
  const ADDR = "0xABCDEF1234567890ABCDEF1234567890ABCDEF12";
  const DESCRIPTOR = {
    detectedAt: 1_700_000_000_000,
    remoteUpdatedAt: 1_700_000_001_000,
    localUpdatedAt: 1_700_000_000_500,
    remoteCid: "bafyREMOTE",
    localCid: "bafyLOCAL"
  };

  it("returns null when no conflict is stored", async () => {
    const result = await getSyncConflict(ADDR);
    expect(result).toBeNull();
  });

  it("persists a conflict descriptor keyed by lowercased address", async () => {
    await setSyncConflict(ADDR.toUpperCase(), DESCRIPTOR);
    const key = STORAGE_KEYS.SYNC_CONFLICT_PREFIX + ADDR.toLowerCase();
    expect(mock.storage.local._store[key]).toEqual(DESCRIPTOR);
  });

  it("reads back the stored conflict", async () => {
    await setSyncConflict(ADDR, DESCRIPTOR);
    const result = await getSyncConflict(ADDR);
    expect(result).toEqual(DESCRIPTOR);
  });

  it("clears the conflict (used when the user resolves it)", async () => {
    await setSyncConflict(ADDR, DESCRIPTOR);
    await clearSyncConflict(ADDR);
    const result = await getSyncConflict(ADDR);
    expect(result).toBeNull();
  });

  it("isolates conflicts across multiple addresses", async () => {
    const ADDR2 = "0xdeadbeef" + "0".repeat(36);
    await setSyncConflict(ADDR, { ...DESCRIPTOR, remoteCid: "bafyA" });
    await setSyncConflict(ADDR2, { ...DESCRIPTOR, remoteCid: "bafyB" });
    const asConflict = (v: unknown) => v as { remoteCid?: string } | null;
    expect(asConflict(await getSyncConflict(ADDR))?.remoteCid).toBe("bafyA");
    expect(asConflict(await getSyncConflict(ADDR2))?.remoteCid).toBe("bafyB");
    await clearSyncConflict(ADDR);
    expect(await getSyncConflict(ADDR)).toBeNull();
    expect(asConflict(await getSyncConflict(ADDR2))?.remoteCid).toBe("bafyB");
  });
});