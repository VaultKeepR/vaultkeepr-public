// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  DEFAULT_HIDDEN_LOCK_MS,
  SessionKeyGuard,
  sessionGuardOptionsFromSettings
} from "../session";
import {
  cancelPendingClipboardClear,
  resolveClipboardClearMs,
  scheduleDefaultClipboardClear,
  useCopyFlash,
  type UseCopyFlashOptions
} from "../../../app/vault/screens/useCopyFlash";
import {
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  saveSettings,
  type Settings
} from "../../../app/vault/screens/settingsStore";
import { VaultLocaleProvider } from "../../../app/vault/i18n";
import { VaultContext, type VaultContextValue } from "../VaultProvider";
import { dangerGate, maskWalletAddress, SettingsPanel, syncErrorLabelKey, syncStatusLabelKey } from "../../../app/vault/screens/SettingsPanel";

type CopyFlashApi = ReturnType<typeof useCopyFlash>;
type UpdateSpy = (patch: Partial<Settings>) => void;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function stubClipboard(rejectEmpty = false): { writes: string[] } {
  const writes: string[] = [];
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: vi.fn(async (text: string): Promise<void> => {
        if (text === "" && rejectEmpty) throw new Error("clipboard-write-denied");
        writes.push(text);
      })
    }
  });
  return { writes };
}

function HookProbe({
  opts,
  onRender
}: {
  opts?: UseCopyFlashOptions;
  onRender: (api: CopyFlashApi) => void;
}) {
  onRender(useCopyFlash(opts));
  return null;
}

function mountHook(opts?: UseCopyFlashOptions): { api: CopyFlashApi; unmount(): void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const ref: { current: CopyFlashApi | null } = { current: null };
  act(() => {
    root.render(
      React.createElement(HookProbe, {
        opts,
        onRender: (api: CopyFlashApi) => {
          ref.current = api;
        }
      })
    );
  });
  return {
    api: ref.current!,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  };
}

function setNativeValue(element: HTMLInputElement | HTMLSelectElement, value: string, checked: boolean): void {
  if (element instanceof HTMLInputElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")!.set!;
    setter.call(element, checked);
  } else {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
    setter.call(element, value);
  }
}

function mountPanel(settings: Settings, update: UpdateSpy): { container: HTMLDivElement; unmount(): void } {
  return mountPanelWithVault(settings, update, null);
}

function mountPanelWithVault(
  settings: Settings,
  update: UpdateSpy,
  vaultContext: VaultContextValue | null
): { container: HTMLDivElement; unmount(): void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(
      React.createElement(
        VaultLocaleProvider,
        null,
        vaultContext
          ? React.createElement(VaultContext.Provider, { value: vaultContext }, React.createElement(SettingsPanel, { settings, update }))
          : React.createElement(SettingsPanel, { settings, update })
      )
    );
  });
  return {
    container,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  };
}

describe("sessionGuardOptionsFromSettings", () => {
  it("maps autoLockMs through and lockOnHidden to the hidden lock timeout", () => {
    expect(sessionGuardOptionsFromSettings({ autoLockMs: 900_000, lockOnHidden: true })).toEqual({
      autoLockMs: 900_000,
      hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS,
      lockOnHiddenImmediately: false
    });
    expect(sessionGuardOptionsFromSettings({ autoLockMs: 900_000, lockOnHidden: false })).toEqual({
      autoLockMs: 900_000,
      hiddenLockMs: 0,
      lockOnHiddenImmediately: false
    });
  });

  it("maps panic mode to immediate hidden lock while keeping the normal timeout otherwise", () => {
    expect(sessionGuardOptionsFromSettings({ autoLockMs: 60_000, lockOnHidden: true, panicMode: true })).toEqual({
      autoLockMs: 60_000,
      hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS,
      lockOnHiddenImmediately: true
    });
    expect(sessionGuardOptionsFromSettings({ autoLockMs: 60_000, lockOnHidden: false, panicMode: true })).toEqual({
      autoLockMs: 60_000,
      hiddenLockMs: 0,
      lockOnHiddenImmediately: false
    });
  });

  it("maps autoLockMs 0 (never) through unchanged", () => {
    expect(sessionGuardOptionsFromSettings({ autoLockMs: 0, lockOnHidden: true }).autoLockMs).toBe(0);
  });

  it("reconfigures a live guard from updated settings and re-arms the pending lock", () => {
    vi.useFakeTimers();
    const guard = new SessionKeyGuard({ autoLockMs: 900_000, hiddenLockMs: 0 });
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(new Uint8Array(32).fill(1));
    guard.configure(sessionGuardOptionsFromSettings({ autoLockMs: 60_000, lockOnHidden: false }));
    vi.advanceTimersByTime(59_999);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(guard.getKey()).toBeNull();
    expect(onLock).toHaveBeenCalledTimes(1);
    guard.dispose();
    vi.useRealTimers();
  });

  it("round-trips security fields through the store and maps them onto guard options", () => {
    const s = { ...defaultSettings(), autoLockMs: 300_000, lockOnHidden: false, clipboardClearMs: 10_000 };
    saveSettings(s);
    const loaded = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY)!) as Settings;
    expect(loaded).toEqual(s);
    expect(sessionGuardOptionsFromSettings(loaded)).toEqual({ autoLockMs: 300_000, hiddenLockMs: 0, lockOnHiddenImmediately: false });
  });
});

describe("resolveClipboardClearMs", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("falls back to the settings store when no option is provided", () => {
    expect(resolveClipboardClearMs()).toBe(defaultSettings().clipboardClearMs);
  });

  it("prefers an explicit number over the store", () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ clipboardClearMs: 30_000 }));
    expect(resolveClipboardClearMs({ clipboardClearMs: 10_000 })).toBe(10_000);
  });

  it("evaluates a getter at resolution time", () => {
    expect(resolveClipboardClearMs({ clipboardClearMs: () => 60_000 })).toBe(60_000);
  });

  it("treats zero, negative, NaN and fractional values safely", () => {
    expect(resolveClipboardClearMs({ clipboardClearMs: 0 })).toBe(0);
    expect(resolveClipboardClearMs({ clipboardClearMs: -5 })).toBe(0);
    expect(resolveClipboardClearMs({ clipboardClearMs: Number.NaN })).toBe(0);
    expect(resolveClipboardClearMs({ clipboardClearMs: () => -1 })).toBe(0);
    expect(resolveClipboardClearMs({ clipboardClearMs: 1500.9 })).toBe(1500);
  });
});

describe("useCopyFlash clipboard clear", () => {
  beforeEach(() => {
    window.localStorage.clear();
    cancelPendingClipboardClear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cancelPendingClipboardClear();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("clears the clipboard after the configured timeout for vault-sensitive copies", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("secret", "detail-copy-password", { clear: true });
    });
    expect(writes).toEqual(["secret"]);
    await act(async () => {
      vi.advanceTimersByTime(29_999);
    });
    expect(writes).toEqual(["secret"]);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(writes).toEqual(["secret", ""]);
    unmount();
  });

  it("does not clear when the copy is not vault-sensitive", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("https://example.com", "detail-copy-url", { clear: false });
    });
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(writes).toEqual(["https://example.com"]);
    unmount();
  });

  it("does not clear when the timeout setting is off", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook({ clipboardClearMs: 0 });
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(writes).toEqual(["secret"]);
    unmount();
  });

  it("does not clear when the getter resolves to zero", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook({ clipboardClearMs: () => 0 });
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(writes).toEqual(["secret"]);
    unmount();
  });

  it("honors an explicit timeout option over the store", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook({ clipboardClearMs: 10_000 });
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(9_999);
    });
    expect(writes).toEqual(["secret"]);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(writes).toEqual(["secret", ""]);
    unmount();
  });

  it("does not schedule a clear when the copy itself failed", async () => {
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn(async () => { throw new Error("denied"); }) }
    });
    const { api, unmount } = mountHook();
    let result: boolean | null = null;
    await act(async () => {
      result = await api.copy("secret", "pw", { clear: true });
    });
    expect(result).toBe(false);
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    unmount();
  });

  it("cancels the pending clear when a newer non-sensitive copy replaces the clipboard", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    await act(async () => {
      await api.copy("ada", "username", { clear: false });
    });
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(writes).toEqual(["secret", "ada"]);
    unmount();
  });

  it("keeps a single pending clear when consecutive vault-sensitive copies overwrite each other", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("first", "pw", { clear: true });
    });
    await act(async () => {
      await api.copy("second", "totp", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(writes).toEqual(["first", "second", ""]);
    unmount();
  });

  it("swallows a failed clipboard wipe", async () => {
    const { writes } = stubClipboard(true);
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(writes).toEqual(["secret"]);
    unmount();
  });

  it("keeps the pending clear scheduled after the hook unmounts", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    unmount();
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(writes).toEqual(["secret", ""]);
  });

  it("reads the timeout from the settings store at copy time", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    await act(async () => {
      await api.copy("first", "pw", { clear: true });
    });
    saveSettings({ ...defaultSettings(), clipboardClearMs: 0 });
    await act(async () => {
      await api.copy("second", "totp", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(writes).toEqual(["first", "second"]);
    unmount();
  });

  it("applies the panic-mode fast wipe live even when the stored timeout is disabled", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    saveSettings({ ...defaultSettings(), clipboardClearMs: 0, panicMode: true });
    await act(async () => {
      await api.copy("secret", "pw", { clear: true });
    });
    await act(async () => {
      vi.advanceTimersByTime(9_999);
    });
    expect(writes).toEqual(["secret"]);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(writes).toEqual(["secret", ""]);
    unmount();
  });

  it("also wipes non-sensitive copies quickly while panic mode is on", async () => {
    const { writes } = stubClipboard();
    const { api, unmount } = mountHook();
    saveSettings({ ...defaultSettings(), panicMode: true });
    await act(async () => {
      await api.copy("lab-user", "username", { clear: false });
    });
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(writes).toEqual(["lab-user", ""]);
    unmount();
  });

  it("scheduleDefaultClipboardClear honors panic mode for direct copies", () => {
    const { writes } = stubClipboard();
    saveSettings({ ...defaultSettings(), clipboardClearMs: 0, panicMode: true });
    scheduleDefaultClipboardClear();
    vi.advanceTimersByTime(9_999);
    expect(writes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(writes).toEqual([""]);
  });
});

describe("SettingsPanel security section", () => {
  it("exposes the auto-lock select wired to update", () => {
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanel(defaultSettings(), update);
    const select = container.querySelector<HTMLSelectElement>("#auto-lock-select");
    expect(select).not.toBeNull();
    expect(container.querySelector('[data-testid="auto-lock-select"]')).not.toBeNull();
    expect(select!.options).toHaveLength(5);
    expect(select!.value).toBe("900000");
    act(() => {
      setNativeValue(select!, "60000", false);
      select!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(update).toHaveBeenCalledWith({ autoLockMs: 60_000 });
    unmount();
  });

  it("exposes the lock-on-hidden checkbox wired to update", () => {
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanel(defaultSettings(), update);
    const wrapper = container.querySelector('[data-testid="lock-visibility-toggle"]');
    expect(wrapper).not.toBeNull();
    const checkbox = wrapper!.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox).not.toBeNull();
    expect(checkbox!.checked).toBe(true);
    act(() => {
      checkbox!.click();
    });
    expect(update).toHaveBeenCalledWith({ lockOnHidden: false });
    unmount();
  });

  it("exposes the clipboard timeout select wired to update", () => {
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanel(defaultSettings(), update);
    const select = container.querySelector<HTMLSelectElement>("#clipboard-timeout-select");
    expect(select).not.toBeNull();
    expect(container.querySelector('[data-testid="clipboard-timeout-select"]')).not.toBeNull();
    expect(select!.options).toHaveLength(4);
    expect(select!.value).toBe("30000");
    act(() => {
      setNativeValue(select!, "0", false);
      select!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(update).toHaveBeenCalledWith({ clipboardClearMs: 0 });
    unmount();
  });

  it("enabling panic mode updates settings without locking the vault", () => {
    const update = vi.fn<UpdateSpy>();
    const lock = vi.fn();
    const vault = { lock, state: { status: "unlocked" }, prfCredentials: [] } as unknown as VaultContextValue;
    const { container, unmount } = mountPanelWithVault(defaultSettings(), update, vault);
    const wrapper = container.querySelector('[data-testid="panic-mode-toggle"]');
    expect(wrapper).not.toBeNull();
    const checkbox = wrapper!.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox).not.toBeNull();
    act(() => {
      checkbox!.click();
    });
    expect(update).toHaveBeenCalledWith({ panicMode: true });
    expect(lock).not.toHaveBeenCalled();
    unmount();
  });

  it("disabling panic mode locks the vault before updating/restoring settings", () => {
    const events: string[] = [];
    const update = vi.fn<UpdateSpy>(() => {
      events.push("update");
    });
    const lock = vi.fn(() => {
      events.push("lock");
    });
    const vault = { lock, state: { status: "unlocked" }, prfCredentials: [] } as unknown as VaultContextValue;
    const { container, unmount } = mountPanelWithVault(
      { ...defaultSettings(), panicMode: true },
      update,
      vault
    );
    const wrapper = container.querySelector('[data-testid="panic-mode-toggle"]');
    const checkbox = wrapper!.querySelector<HTMLInputElement>('input[type="checkbox"]');
    act(() => {
      checkbox!.click();
    });
    expect(lock).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ panicMode: false });
    expect(events).toEqual(["lock", "update"]);
    unmount();
  });
});

describe("dangerGate", () => {
  it("accepts the exact expected word", () => {
    expect(dangerGate("DELETE", "DELETE")).toBe(true);
  });

  it("trims surrounding whitespace", () => {
    expect(dangerGate("  DELETE  ", "DELETE")).toBe(true);
  });

  it("rejects wrong words, casing and empty input", () => {
    expect(dangerGate("delete", "DELETE")).toBe(false);
    expect(dangerGate("EXPORT", "DELETE")).toBe(false);
    expect(dangerGate("", "DELETE")).toBe(false);
    expect(dangerGate("DELETED", "DELETE")).toBe(false);
  });
});

describe("settings sync card", () => {
  it("maps sync statuses to their message keys", () => {
    expect(syncStatusLabelKey("synced")).toBe("syncSynced");
    expect(syncStatusLabelKey("syncing")).toBe("syncSyncing");
    expect(syncStatusLabelKey("error")).toBe("syncError");
    expect(syncStatusLabelKey("offline")).toBe("syncOffline");
    expect(syncStatusLabelKey("idle")).toBe("syncStatus");
  });

  it("maps a sync failure to a user-facing message, never the raw token", () => {
    expect(syncErrorLabelKey("sync-upload-failed-500")).toBe("syncErrorUpload");
    expect(syncErrorLabelKey("sync-cid-failed-503")).toBe("syncErrorFetch");
    expect(syncErrorLabelKey("sync-auth-failed")).toBe("syncErrorAuth");
    expect(syncErrorLabelKey("sync-identity-mismatch")).toBe("syncErrorIdentity");
    expect(syncErrorLabelKey(null)).toBe("syncErrorGeneric");
    expect(syncErrorLabelKey("Internal Server Error / relay exploded")).toBe("syncErrorGeneric");
  });

  it("masks wallet addresses keeping the 0x prefix and the tail", () => {
    expect(maskWalletAddress("0x123400000000000000000000000000000000abcd")).toBe("0x1234…abcd");
    expect(maskWalletAddress("short")).toBe("short");
  });

  it("renders sync readouts from the vault context and wires the manual sync button", async () => {
    const syncNow = vi.fn(async () => {});
    const vaultContext = {
      syncState: { status: "synced", syncedAt: 1_700_000_000_000, error: null },
      syncNow,
      prfCredentials: []
    } as unknown as VaultContextValue;
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanelWithVault(defaultSettings(), update, vaultContext);
    act(() => {
      (container.querySelector('[data-testid="settings-tab-sync"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="settings-sync-status"]')!.textContent).toBe("Synced");
    const last = container.querySelector('[data-testid="settings-sync-last"]')!;
    expect(last.textContent).not.toBe("Never");
    expect(last.textContent!.length).toBeGreaterThan(0);
    await act(async () => {});
    expect(container.querySelector('[data-testid="settings-sync-address"]')!.textContent).toBe("Unknown");
    act(() => {
      (container.querySelector('[data-testid="settings-sync-now"]') as HTMLButtonElement).click();
    });
    await act(async () => {});
    expect(syncNow).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("falls back to the never label when the vault has not synced yet", async () => {
    const vaultContext = {
      syncState: { status: "idle", syncedAt: null, error: null },
      syncNow: vi.fn(async () => {}),
      prfCredentials: []
    } as unknown as VaultContextValue;
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanelWithVault(defaultSettings(), update, vaultContext);
    act(() => {
      (container.querySelector('[data-testid="settings-tab-sync"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="settings-sync-status"]')!.textContent).toBe("Sync");
    expect(container.querySelector('[data-testid="settings-sync-last"]')!.textContent).toBe("Never");
    unmount();
  });
});

describe("passkey enrollment section", () => {
  const unlockedState = { status: "unlocked", vault: null, error: null, hasStoredVault: true };

  function mountWithEnroll(
    status: string,
    enroll: () => Promise<void>
  ): { container: HTMLDivElement; unmount(): void } {
    const vaultContext = {
      state: { ...unlockedState, status },
      enrollPasswordPasskey: enroll,
      passkeyUnlock: false,
      prfCredentials: [],
      removePrfCredential: async () => {}
    } as unknown as VaultContextValue;
    const update = vi.fn<UpdateSpy>();
    return mountPanelWithVault(defaultSettings(), update, vaultContext);
  }


  it("lists enrolled passkeys and removes after confirmation", async () => {
    const remove = vi.fn(async () => {});
    const vaultContext = {
      state: { ...unlockedState, status: "unlocked", vault: null, error: null, hasStoredVault: true },
      enrollPasswordPasskey: async () => {},
      passkeyUnlock: true,
      prfCredentials: [
        { credentialId: "cred-a", deviceName: "settingsPrfTouchId", createdAt: "2026-01-15T00:00:00.000Z" }
      ],
      removePrfCredential: remove
    } as unknown as VaultContextValue;
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanelWithVault(defaultSettings(), update, vaultContext);
    const row = container.querySelector('[data-testid="prf-credential-cred-a"]');
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain("Touch ID (Mac)");
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="prf-remove-cred-a"]')!.click();
    });
    const confirm = container.querySelector<HTMLButtonElement>('[data-testid="prf-delete-confirm"]');
    expect(confirm).not.toBeNull();
    await act(async () => {
      confirm!.click();
    });
    expect(remove).toHaveBeenCalledWith("cred-a");
    unmount();
  });

  it("renders nothing without a vault context", () => {
    const update = vi.fn<UpdateSpy>();
    const { container, unmount } = mountPanel(defaultSettings(), update);
    expect(container.querySelector('[data-testid="passkey-enroll-section"]')).toBeNull();
    unmount();
  });

  it("disables the enroll control while the vault is locked", async () => {
    const enroll = vi.fn(async () => {});
    const { container, unmount } = mountWithEnroll("locked", enroll);
    const button = container.querySelector<HTMLButtonElement>('[data-testid="passkey-enroll"]');
    expect(button).not.toBeNull();
    expect(button!.disabled).toBe(true);
    act(() => {
      button!.click();
    });
    await act(async () => {});
    expect(enroll).not.toHaveBeenCalled();
    unmount();
  });

  it("invokes enrollment from the security section", async () => {
    const enroll = vi.fn(async () => {});
    const { container, unmount } = mountWithEnroll("unlocked", enroll);
    const button = container.querySelector<HTMLButtonElement>('[data-testid="passkey-enroll"]');
    expect(button!.disabled).toBe(false);
    act(() => {
      button!.click();
    });
    await act(async () => {});
    expect(enroll).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="passkey-enroll-error"]')).toBeNull();
    unmount();
  });

  it("surfaces the passkey-not-supported failure", async () => {
    const enroll = vi.fn(async () => {
      throw new Error("passkeyNotSupported");
    });
    const { container, unmount } = mountWithEnroll("unlocked", enroll);
    const button = container.querySelector<HTMLButtonElement>('[data-testid="passkey-enroll"]');
    act(() => {
      button!.click();
    });
    await act(async () => {});
    const error = container.querySelector('[data-testid="passkey-enroll-error"]');
    expect(error).not.toBeNull();
    expect(error!.textContent).toBe("This passkey does not support PRF encryption. Use a master password.");
    unmount();
  });
});
