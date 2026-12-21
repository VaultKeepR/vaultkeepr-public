// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  createEmptyVault,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  type Vault
} from "@vaultkeepr/core";

vi.mock("../syncClient", () => ({
  fetchRemoteVaultCid: vi.fn(async () => ({ cid: null, updatedAt: null })),
  downloadRemoteVault: vi.fn(async () => "{}"),
  publishVaultSync: vi.fn(async () => ({ cid: "cid-local", updatedAt: 1000 }))
}));

vi.mock("../syncIdentity", () => ({
  resolveLocalIdentity: vi.fn(() => ({
    account: { signMessage: async () => "sig" },
    address: "0xlocal",
    source: "local"
  })),
  resolvePairedIdentity: vi.fn(async () => ({
    account: { signMessage: async () => "sig" },
    address: "0xwallet",
    source: "paired-secretkey"
  })),
  signSyncMessage: vi.fn(async () => ({ signature: "sig", message: "msg" }))
}));

vi.mock("../syncPayload", () => ({
  buildSyncPayload: vi.fn(async (_secret: string, vault: unknown) => ({
    payloadStr: JSON.stringify({ vault }),
    updatedAt: 1000
  })),
  decryptSyncPayload: vi.fn(async (_secret: string, raw: string) => ({
    vault: JSON.parse(raw).vault,
    updatedAt: 1000
  }))
}));

vi.mock("../prf", () => {
  let credentialSeq = 0;
  return {
    derivePrfKey: vi.fn(async () => new Uint8Array(32).fill(9)),
    derivePrfKeyForCredential: vi.fn(async () => new Uint8Array(32).fill(7)),
    enrollPrfCredential: vi.fn(async () => `cred-${++credentialSeq}`),
    getPrfSalt: vi.fn(() => new Uint8Array(32)),
    detectPrfDeviceKey: vi.fn(() => "settingsPrfTouchId")
  };
});

vi.mock("../keyJoin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../keyJoin")>();
  return {
    ...actual,
    receiveJoinCode: vi.fn(async () => ({ ok: true, secretKey: "ab".repeat(32) }))
  };
});

vi.mock("../accountJoin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../accountJoin")>();
  const { sealVaultWithPassword } = await import("../cryptoOrchestration");
  return {
    ...actual,
    restoreAccountVault: vi.fn(async (secretKey: string, password: string) => {
      const vault: Vault = {
        ...createEmptyVault(),
        version: 2,
        secretKey,
        entries: [
          { id: "joined", url: "https://joined.test", username: "joiner", password: "pw-joined", modifiedAt: 10 }
        ]
      };
      const sealed = await sealVaultWithPassword(vault, password);
      return {
        ...sealed,
        vault,
        identity: {
          account: { signMessage: async () => "sig" },
          address: "0xjoined",
          source: "paired-secretkey" as const
        },
        secretKey,
        syncBaseJson: JSON.stringify(vault),
        syncLastUpdatedAt: 1000
      };
    })
  };
});

import { VaultProvider } from "../VaultProvider";
import { useVault } from "../useVault";
import { LockedScreen } from "../../../app/vault/screens/LockedScreen";
import { VaultLocaleProvider } from "../../../app/vault/i18n";
import { createIndexedDbVaultStore } from "../storeIndexedDb";
import { resolvePairedIdentity } from "../syncIdentity";

const PAIR_SECRET = "cd".repeat(32);
const ACCOUNT_KEY = "ab".repeat(32);
const BACKUP_PASSWORD = "Backup-Pass-1234";
const NEW_BACKUP_PASSWORD = "New-Backup-Pass-5678";

// Minimal in-memory IndexedDB implementing only the operations used by storeIndexedDb.
const idb = (() => {
  const databases = new Map<string, Map<string, Map<string, unknown>>>();
  function request<T>(run: () => T, onDone?: () => void) {
    const req: {
      result?: T;
      error: unknown;
      onsuccess: (() => void) | null;
      onerror: (() => void) | null;
    } = { result: undefined, error: null, onsuccess: null, onerror: null };
    setTimeout(() => {
      try {
        req.result = run();
        req.onsuccess?.();
      } catch (error) {
        req.error = error;
        req.onerror?.();
      } finally {
        onDone?.();
      }
    }, 0);
    return req;
  }
  const fake = {
    open(name: string) {
      const req: {
        result?: unknown;
        error: unknown;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      } = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      setTimeout(() => {
        let stores = databases.get(name);
        const created = !stores;
        if (!stores) {
          stores = new Map();
          databases.set(name, stores);
        }
        const storeMap = stores;
        const db = {
          objectStoreNames: { contains: (store: string) => storeMap.has(store) },
          createObjectStore: (store: string) => {
            storeMap.set(store, new Map());
            return {};
          },
          close: () => undefined,
          transaction: (storeName: string) => {
            const store = storeMap.get(storeName)!;
            let pending = 0;
            let done = false;
            const tx: {
              error: unknown;
              oncomplete: (() => void) | null;
              onabort: (() => void) | null;
              objectStore: () => unknown;
            } = { error: null, oncomplete: null, onabort: null, objectStore: () => null };
            const completeWhenIdle = () => {
              if (done || pending > 0) return;
              done = true;
              setTimeout(() => tx.oncomplete?.(), 0);
            };
            tx.objectStore = () => ({
              get: (key: string) => request(() => store.get(key)),
              put: (value: unknown, key: string) => {
                pending += 1;
                return request(
                  () => {
                    store.set(key, value);
                  },
                  () => {
                    pending -= 1;
                    completeWhenIdle();
                  }
                );
              },
              delete: (key: string) => {
                pending += 1;
                return request(
                  () => {
                    store.delete(key);
                  },
                  () => {
                    pending -= 1;
                    completeWhenIdle();
                  }
                );
              }
            });
            completeWhenIdle();
            return tx;
          }
        };
        req.result = db;
        if (created) req.onupgradeneeded?.();
        req.onsuccess?.();
      }, 0);
      return req;
    }
  };
  return {
    fake,
    reset: () => databases.clear()
  };
})();

let captured: ReturnType<typeof useVault> | null = null;
let container: HTMLDivElement;
let root: Root;

function Harness(): React.ReactElement {
  const vault = useVault();
  captured = vault;
  if (vault.state.status === "unlocked") {
    return React.createElement(
      "div",
      { "data-testid": "harness-unlocked" },
      vault.state.vault?.entries[0]?.password ?? "empty"
    );
  }
  if (vault.state.status === "locked") {
    return React.createElement(LockedScreen, {
      onUnlockPassword: vault.unlockWithPassword,
      onUnlockPrf: vault.unlockWithPrf
    });
  }
  return React.createElement("div", { "data-testid": `harness-${vault.state.status}` });
}

async function renderApp(): Promise<void> {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(VaultProvider, null, React.createElement(Harness))
      )
    );
  });
}

async function unmountApp(): Promise<void> {
  await act(async () => {
    // Let any background sync/status write settle before the next test resets the store.
    await new Promise((resolve) => setTimeout(resolve, 80));
    root.unmount();
  });
  container.remove();
  document.body.innerHTML = "";
}

async function waitForCondition(check: () => boolean, timeoutMs = 30_000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error("timeout waiting for condition");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

function setNativeValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function sourceVault(entryPassword: string): Vault {
  return {
    ...createEmptyVault(),
    version: 2,
    entries: [{ id: "a", url: "https://a.test", username: "alice", password: entryPassword, modifiedAt: 10 }]
  };
}

function pairedPayload(
  vault: Vault,
  masterPassword: string,
  authType: "password" | "passkey",
  secretKey = ACCOUNT_KEY
): { receiverKp: ReturnType<typeof generatePairKeypair>; sourcePublicKeyHex: string; encrypted: string } {
  const receiverKp = generatePairKeypair();
  const sourceKp = generatePairKeypair();
  const shared = derivePairSecret(sourceKp.privateKey, receiverKp.publicKeyHex);
  const payload = {
    version: 1 as const,
    vault,
    masterPassword,
    authType,
    walletAddress: "0xwallet",
    secretKey,
    transferredAt: 1
  };
  return {
    receiverKp,
    sourcePublicKeyHex: sourceKp.publicKeyHex,
    encrypted: encryptForPair(JSON.stringify(payload), shared)
  };
}

async function pairFromPasskeyDevice(entryPassword = "pw-original"): Promise<void> {
  const pair = pairedPayload(sourceVault(entryPassword), PAIR_SECRET, "passkey");
  await act(async () => {
    await captured!.consumePairResult(pair.receiverKp, pair.encrypted, pair.sourcePublicKeyHex);
  });
  await waitForCondition(() => captured!.state.status === "unlocked");
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  if (!(globalThis as { crypto?: Crypto }).crypto?.subtle) {
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  }
});

beforeEach(() => {
  vi.clearAllMocks();
  idb.reset();
  Object.defineProperty(globalThis, "indexedDB", { value: idb.fake, configurable: true });
  captured = null;
});

afterEach(async () => {
  await unmountApp();
  idb.reset();
});

describe("web backup password for passkey paired/jointed vaults", () => {
  it("shows a required backup password and reopens a paired passkey vault after reload, change and passkey removal", async () => {
    await renderApp();
    await waitForCondition(() => captured?.state.status === "no-vault");
    await pairFromPasskeyDevice();

    expect(captured!.kdfMode).toBe("password");
    expect(captured!.requiresBackupPassword).toBe(true);
    expect(captured!.passkeyUnlock).toBe(false);
    expect(captured!.backupPasswordSet).toBe(false);

    await act(async () => {
      await captured!.enrollPasswordPasskey();
    });
    expect(captured!.passkeyUnlock).toBe(true);
    const enrolledBlob = await createIndexedDbVaultStore().get();
    expect(enrolledBlob?.prfBlob?.credentialId).toBe("cred-1");

    await expect(captured!.setBackupPassword("too-short")).rejects.toThrow("backupPasswordTooShort");
    expect(captured!.backupPasswordSet).toBe(false);

    await act(async () => {
      await captured!.setBackupPassword(BACKUP_PASSWORD);
    });
    expect(captured!.backupPasswordSet).toBe(true);
    expect(await captured!.verifyBackupPassword(BACKUP_PASSWORD)).toBe(true);
    expect(await captured!.verifyBackupPassword("Wrong-Backup-1234")).toBe(false);

    const stored = await createIndexedDbVaultStore().get();
    expect(stored?.backupEnvelope).toBeTruthy();
    expect(stored?.backupEnvelope).not.toContain(PAIR_SECRET);
    expect(stored?.backupEnvelope).not.toContain(BACKUP_PASSWORD);
    expect(stored?.requiresBackupPassword).toBe(true);
    const oldEnvelope = stored!.backupEnvelope!;

    // Full reload: a new provider boots from IndexedDB, locked.
    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    expect(captured!.backupPasswordSet).toBe(true);
    expect(captured!.passkeyUnlock).toBe(true);
    expect(captured!.requiresBackupPassword).toBe(true);

    const toggle = document.querySelector<HTMLButtonElement>('[data-testid="unlock-backup-toggle"]');
    expect(toggle).not.toBeNull();
    act(() => {
      toggle!.click();
    });
    const input = document.querySelector<HTMLInputElement>('[data-testid="unlock-password"]')!;
    act(() => {
      setNativeValue(input, "Wrong-Backup-1234");
    });
    act(() => {
      document.querySelector<HTMLButtonElement>('[data-testid="unlock-submit"]')!.click();
    });
    await waitForCondition(
      () => document.querySelector('[data-testid="unlock-error"]')?.textContent === "Wrong backup password."
    );
    expect(captured!.state.status).toBe("locked");

    act(() => {
      setNativeValue(document.querySelector<HTMLInputElement>('[data-testid="unlock-password"]')!, BACKUP_PASSWORD);
    });
    act(() => {
      document.querySelector<HTMLButtonElement>('[data-testid="unlock-submit"]')!.click();
    });
    await waitForCondition(() => document.querySelector('[data-testid="harness-unlocked"]')?.textContent === "pw-original");
    expect(resolvePairedIdentity).toHaveBeenCalledWith(PAIR_SECRET, ACCOUNT_KEY, "0xwallet");

    // Changing the backup password replaces the envelope and invalidates the old one.
    await act(async () => {
      await captured!.setBackupPassword(NEW_BACKUP_PASSWORD);
    });
    expect(await captured!.verifyBackupPassword(BACKUP_PASSWORD)).toBe(false);
    expect(await captured!.verifyBackupPassword(NEW_BACKUP_PASSWORD)).toBe(true);
    const changed = await createIndexedDbVaultStore().get();
    expect(changed?.backupEnvelope).toBeTruthy();
    expect(changed?.backupEnvelope).not.toBe(oldEnvelope);

    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    await expect(captured!.unlockWithBackupPassword(BACKUP_PASSWORD)).rejects.toThrow("backupPasswordIncorrect");
    expect(captured!.state.status).toBe("locked");
    await act(async () => {
      await captured!.unlockWithBackupPassword(NEW_BACKUP_PASSWORD);
    });
    await waitForCondition(() => captured!.state.status === "unlocked");

    // Removing the active passkey leaves the backup password usable after another reload.
    await act(async () => {
      await captured!.removePrfCredential("cred-1");
    });
    expect(captured!.passkeyUnlock).toBe(false);
    expect(captured!.backupPasswordSet).toBe(true);
    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    expect(captured!.passkeyUnlock).toBe(false);
    expect(document.querySelector('[data-testid="unlock-passkey"]')).toBeNull();
    expect(document.querySelector('[data-testid="unlock-backup-toggle"]')).not.toBeNull();
    await act(async () => {
      await captured!.unlockWithBackupPassword(NEW_BACKUP_PASSWORD);
    });
    await waitForCondition(() => captured!.state.status === "unlocked");

    // Changing the passkey (new credential) keeps the backup envelope usable, and resetting
    // the mock sequence lets the later reload enroll a fresh passkey for the final PRF check.
    await act(async () => {
      await captured!.enrollPasswordPasskey();
    });
    expect(captured!.passkeyUnlock).toBe(true);

    // Removing the backup password clears it from IndexedDB; passkey unlock still works.
    await act(async () => {
      await captured!.removeBackupPassword();
    });
    expect(captured!.backupPasswordSet).toBe(false);
    expect((await createIndexedDbVaultStore().get())?.backupEnvelope).toBeNull();
    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    expect(captured!.backupPasswordSet).toBe(false);
    expect(document.querySelector('[data-testid="unlock-backup-toggle"]')).toBeNull();
    await expect(captured!.unlockWithBackupPassword(NEW_BACKUP_PASSWORD)).rejects.toThrow("backupPasswordIncorrect");
    await act(async () => {
      await captured!.unlockWithPrf();
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
  }, 180_000);

  it("clears a stale backup envelope when a new pair replaces the vault", async () => {
    await renderApp();
    await waitForCondition(() => captured?.state.status === "no-vault");
    await pairFromPasskeyDevice("pw-first");
    await act(async () => {
      await captured!.setBackupPassword(BACKUP_PASSWORD);
    });
    expect(captured!.backupPasswordSet).toBe(true);

    const secondSecret = "ef".repeat(32);
    const pair = pairedPayload(sourceVault("pw-second"), secondSecret, "passkey");
    await act(async () => {
      await captured!.consumePairResult(pair.receiverKp, pair.encrypted, pair.sourcePublicKeyHex);
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    expect(captured!.backupPasswordSet).toBe(false);
    expect(captured!.requiresBackupPassword).toBe(true);
    expect((await createIndexedDbVaultStore().get())?.backupEnvelope).toBeNull();

    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    expect(captured!.backupPasswordSet).toBe(false);
    await expect(captured!.unlockWithBackupPassword(BACKUP_PASSWORD)).rejects.toThrow("backupPasswordIncorrect");
    await act(async () => {
      await captured!.unlockWithPassword(secondSecret);
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    expect(captured!.state.vault?.entries[0]?.password).toBe("pw-second");
  }, 120_000);

  it("clears a stale backup envelope when a pair merge adopts the sender vault", async () => {
    await renderApp();
    await waitForCondition(() => captured?.state.status === "no-vault");
    await pairFromPasskeyDevice("pw-first");
    await act(async () => {
      await captured!.setBackupPassword(BACKUP_PASSWORD);
    });
    const merged: Vault = {
      ...sourceVault("pw-merged"),
      secretKey: ACCOUNT_KEY,
      entries: [
        ...sourceVault("pw-first").entries,
        { id: "merged", url: "https://m.test", username: "m", password: "pw-merged", modifiedAt: 10 }
      ]
    };
    const secondSecret = "12".repeat(32);
    const pair = pairedPayload(sourceVault("pw-remote"), secondSecret, "passkey");
    let adopted = false;
    await act(async () => {
      adopted = await captured!.consumePairMergeResult(
        merged,
        pair.receiverKp,
        pair.encrypted,
        pair.sourcePublicKeyHex
      );
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    expect(adopted).toBe(true);
    expect(captured!.requiresBackupPassword).toBe(true);
    expect(captured!.backupPasswordSet).toBe(false);
    expect((await createIndexedDbVaultStore().get())?.backupEnvelope).toBeNull();
  }, 120_000);

  it("lets a joined password vault with an enrolled passkey create and use a backup password", async () => {
    await renderApp();
    await waitForCondition(() => captured?.state.status === "no-vault");
    let outcome: unknown = null;
    await act(async () => {
      outcome = await captured!.joinWithCode("synthetic-join-code", "Joined-Pass-1234");
    });
    expect(outcome).toEqual({ ok: true });
    expect(captured!.kdfMode).toBe("password");
    expect(captured!.requiresBackupPassword).toBe(false);
    expect(captured!.passkeyUnlock).toBe(false);

    await act(async () => {
      await captured!.enrollPasswordPasskey();
    });
    expect(captured!.passkeyUnlock).toBe(true);
    await act(async () => {
      await captured!.setBackupPassword(BACKUP_PASSWORD);
    });
    expect(captured!.backupPasswordSet).toBe(true);
    expect(captured!.requiresBackupPassword).toBe(false);

    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    expect(captured!.backupPasswordSet).toBe(true);
    await act(async () => {
      await captured!.unlockWithBackupPassword(BACKUP_PASSWORD);
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    expect(captured!.state.vault?.entries[0]?.password).toBe("pw-joined");

    // The user's own master password still unlocks the joined vault too.
    await act(async () => {
      captured!.lock();
    });
    await act(async () => {
      await captured!.unlockWithPassword("Joined-Pass-1234");
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
  }, 120_000);

  it("keeps plain password and PRF vaults working without regression", async () => {
    await renderApp();
    await waitForCondition(() => captured?.state.status === "no-vault");
    await act(async () => {
      await captured!.createWithPassword("Master-Pass-1234");
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    expect(captured!.requiresBackupPassword).toBe(false);
    expect(captured!.passkeyUnlock).toBe(false);
    expect((await createIndexedDbVaultStore().get())?.requiresBackupPassword).toBe(false);
    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    await act(async () => {
      await captured!.unlockWithPassword("Master-Pass-1234");
    });
    await waitForCondition(() => captured!.state.status === "unlocked");

    await unmountApp();
    idb.reset();
    captured = null;
    await renderApp();
    await waitForCondition(() => captured?.state.status === "no-vault");
    await act(async () => {
      await captured!.createWithPrf("cred-prf");
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    expect(captured!.kdfMode).toBe("prf");
    expect(captured!.passkeyUnlock).toBe(true);
    expect(captured!.requiresBackupPassword).toBe(true);
    await act(async () => {
      await captured!.setBackupPassword(BACKUP_PASSWORD);
    });
    await unmountApp();
    await renderApp();
    await waitForCondition(() => captured?.state.status === "locked");
    await act(async () => {
      await captured!.unlockWithBackupPassword(BACKUP_PASSWORD);
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
    await act(async () => {
      captured!.lock();
    });
    await act(async () => {
      await captured!.unlockWithPrf();
    });
    await waitForCondition(() => captured!.state.status === "unlocked");
  }, 180_000);
});
