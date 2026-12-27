import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const ipfsStub = vi.hoisted(() => ({ raw: null as string | null }));
vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromIpfs: vi.fn(async () => ipfsStub.raw),
  setIpfsGateways: vi.fn()
}));
vi.mock("@vaultkeepr/sync", () => ({
  detectPayloadFormat: () => "vault",
  importBinary: vi.fn(),
  purgeTombstones: vi.fn(),
  toVault: vi.fn(),
  migrateLegacyPayload: vi.fn()
}));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import {
  encryptVault,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  getHiddenWalletFromSecretKey,
  serializeVault
} from "@vaultkeepr/core";

// Each test derives Argon2 at the default cost several times (beforeEach
// payload + the decrypt candidate chain); on a loaded runner that can exceed
// the 10s hook default and 5s test default while staying correct.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const BACKUP_PASSWORD = "the-real-backup-password";
const WRONG_PASSWORD = "definitely-not-it";
const SECRET_KEY = "0x" + "ab".repeat(32);
const TEST_ARGON2 = { t: 1, m: 1024, p: 1 };

const SESSION_SECRET_KEY = "vaultKeeperSyncSecretKey";
const STORACHA_SYNC = "vaultKeeperStorachaSync";
// The backup rotates over three keys and _0 is the current one (storage.js).
const EXTENSION_BACKUP = "vaultKeeperExtensionBackup_0";
const LEGACY_EXTENSION_BACKUP = "vaultKeeperExtensionBackup";

type Listener = (message: any, sender: any, sendResponse: (r?: unknown) => void) => boolean | void;

let mock: MockChrome;
let listeners: Listener[];

function dispatch(message: unknown): Promise<any> {
  return new Promise((resolve) => {
    for (const listener of listeners) {
      if (listener(message, {}, resolve) === true) return;
    }
    resolve(undefined);
  });
}

/** Vault payload sealed with Argon2(stored secret key), the shape a PRF account syncs. */
async function prfPayload() {
  const salt = generateSaltArgon2();
  // Default Argon2 cost, as the decrypt path derives it: TEST_ARGON2 here would produce a
  // key the client never derives, and every candidate would fail on the commitment.
  const key = await deriveKeyFromPasswordArgon2(SECRET_KEY, salt);
  const vault = serializeVault({
    version: 1,
    entries: [{ id: "e-1", url: "https://example.com", username: "alice", password: "p1" }],
    folders: []
  } as never);
  const encrypted = encryptVault(vault, new Uint8Array(key), { wipeKeyAfterUse: false });
  return JSON.stringify({
    version: 4,
    salt: Buffer.from(salt).toString("hex"),
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    commitment: encrypted.commitment,
    // Newer than the local backup, so the unlock flow has to go through the IPFS payload
    // (and therefore through the password gate) instead of the local backup shortcut.
    updatedAt: Date.now() + 60_000
  });
}

beforeEach(async () => {
  mock = installChromeMock();
  resetChromeMock(mock);
  listeners = [];
  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation((fn: Listener) => {
    listeners.push(fn);
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("config.json")) return { ok: true, status: 200, json: async () => ({}) };
      if (url.includes("/api/vault-cid")) return { ok: true, status: 200, json: async () => ({ cid: null }) };
      return { ok: true, status: 200, json: async () => ({}) };
    })
  );

  ipfsStub.raw = await prfPayload();

  // A PRF device: the secret key is cached in session and the address is pinned to a CID.
  await mock.storage.session.set({ [SESSION_SECRET_KEY]: SECRET_KEY });
  const { address } = await getHiddenWalletFromSecretKey(SECRET_KEY);
  await mock.storage.local.set({
    [STORACHA_SYNC]: {
      vaultCid: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
      address: address.toLowerCase(),
      syncedAt: Date.now(),
      lastKnownUpdatedAt: 0
    }
  });

  const { saveLocalBackup } = await import("../../background-src/vault-sync.js");
  await saveLocalBackup(
    [{ id: "e-1", url: "https://example.com", username: "alice", password: "p1" }],
    BACKUP_PASSWORD,
    TEST_ARGON2
  );

  const { setupMessageHandlers } = await import("../../background-src/messaging.js");
  setupMessageHandlers();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.resetModules();
  await new Promise((resolve) => setTimeout(resolve, 0));
});

function backupBlob(): string | undefined {
  return mock.storage.local._store[EXTENSION_BACKUP] as string | undefined;
}

describe("UNLOCK_FROM_IPFS on a PRF account with a backup password", () => {
  it("refuses a wrong password and leaves the backup alone", async () => {
    const before = backupBlob();
    expect(typeof before).toBe("string");

    const res = await dispatch({ type: "UNLOCK_FROM_IPFS", password: WRONG_PASSWORD });

    expect(res?.ok).toBe(false);
    expect(res?.error).toBe("Mot de passe incorrect.");
    // Nothing was cached, so the next write cannot re-encrypt the backup under the wrong value.
    const { getCachedPasswordAsync } = await import("../../background-src/storage.js");
    expect(await getCachedPasswordAsync()).toBeNull();
    expect(backupBlob()).toBe(before);
    const session = await mock.storage.session.get(["vaultLocked"]);
    expect(session?.vaultLocked).not.toBe(false);
  });

  it("does not lock the user out when the backup cannot be read by this build", async () => {
    // A backup written by a build with another format version: the secret key can still open
    // the vault, so the gate must not turn an unreadable file into a lockout.
    const blob = backupBlob();
    const parsed = JSON.parse(blob as string);
    await mock.storage.local.set({
      [EXTENSION_BACKUP]: JSON.stringify({ ...parsed, version: 99 }),
      [LEGACY_EXTENSION_BACKUP]: JSON.stringify({ ...parsed, version: 99 })
    });

    const res = await dispatch({ type: "UNLOCK_FROM_IPFS", password: WRONG_PASSWORD });

    expect(res?.error).not.toBe("Mot de passe incorrect.");
    const session = await mock.storage.session.get(["vaultEntries", "vaultLocked"]);
    expect(session?.vaultLocked).toBe(false);
    expect(session?.vaultEntries).toHaveLength(1);
    // The unreadable file is left exactly as it was found.
    expect(backupBlob()).toBe(JSON.stringify({ ...parsed, version: 99 }));
  });

  it("opens with the device key when asked and re-seals the backup with the typed password", async () => {
    const before = backupBlob();
    expect(typeof before).toBe("string");

    const res = await dispatch({
      type: "UNLOCK_FROM_IPFS",
      password: WRONG_PASSWORD,
      allowDeviceKey: true
    });

    expect(res?.ok).toBe(true);
    expect(res?.backupResealed).toBe(true);
    // The vault opened on the device key, and the session holds the typed password so the
    // next autosave writes the backup the user was promised.
    const session = await mock.storage.session.get(["vaultEntries", "vaultLocked"]);
    expect(session?.vaultLocked).toBe(false);
    expect(session?.vaultEntries).toHaveLength(1);
    const { getCachedPasswordAsync } = await import("../../background-src/storage.js");
    expect(await getCachedPasswordAsync()).toBe(WRONG_PASSWORD);

    // The blob really changed, and the typed password now opens it.
    const after = backupBlob();
    expect(typeof after).toBe("string");
    expect(after).not.toBe(before);
    const { importEncryptedVault } = await import("@vaultkeepr/core");
    const restored = await importEncryptedVault(after as string, WRONG_PASSWORD);
    expect(restored?.vault?.entries).toHaveLength(1);
    await expect(
      importEncryptedVault(after as string, BACKUP_PASSWORD)
    ).rejects.toBeTruthy();
  });

  it("still refuses the same wrong password without allowDeviceKey", async () => {
    const res = await dispatch({ type: "UNLOCK_FROM_IPFS", password: WRONG_PASSWORD });
    expect(res?.ok).toBe(false);
    expect(res?.error).toBe("Mot de passe incorrect.");
  });

  it("opens the vault with the backup password", async () => {
    const res = await dispatch({ type: "UNLOCK_FROM_IPFS", password: BACKUP_PASSWORD });

    // The gate did not refuse: the payload decrypted through the secret-key candidate and
    // the vault is in session.
    expect(res?.ok).toBe(true);
    const { getCachedPasswordAsync } = await import("../../background-src/storage.js");
    expect(await getCachedPasswordAsync()).toBe(BACKUP_PASSWORD);
    const session = await mock.storage.session.get(["vaultEntries", "vaultLocked"]);
    expect(session?.vaultLocked).toBe(false);
    expect(session?.vaultEntries).toHaveLength(1);
  });
});
