// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { VaultContext, type VaultContextValue } from "../VaultProvider";
import { LockedScreen } from "../../../app/vault/screens/LockedScreen";
import { VaultLocaleProvider } from "../../../app/vault/i18n";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function stubContext(
  passkeyUnlock: boolean,
  overrides: Partial<VaultContextValue> = {}
): VaultContextValue {
  return {
    state: { status: "locked", vault: null, error: null, hasStoredVault: true },
    passkeyUnlock,
    backupPasswordSet: false,
    requiresBackupPassword: false,
    unlockWithPassword: async () => {},
    unlockWithPrf: async () => {},
    unlockWithBackupPassword: async () => {},
    ...overrides
  } as unknown as VaultContextValue;
}

function mountLocked(
  passkeyUnlock: boolean,
  overrides: Partial<VaultContextValue> = {}
): { container: HTMLDivElement; unmount(): void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(
          VaultContext.Provider,
          { value: stubContext(passkeyUnlock, overrides) },
          React.createElement(LockedScreen, {
            onUnlockPassword: async () => {},
            onUnlockPrf: async () => {}
          })
        )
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

describe("LockedScreen passkey visibility", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    window.localStorage.clear();
  });

  it("hides the passkey button for password-only vaults", () => {
    const { container, unmount } = mountLocked(false);
    expect(container.querySelector('[data-testid="unlock-passkey"]')).toBeNull();
    expect(container.querySelector('[data-testid="unlock-submit"]')).not.toBeNull();
    unmount();
  });

  it("shows the passkey button when the vault supports prf unlock", () => {
    const { container, unmount } = mountLocked(true);
    expect(container.querySelector('[data-testid="unlock-passkey"]')).not.toBeNull();
    unmount();
  });
});

describe("LockedScreen backup password", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    window.localStorage.clear();
  });

  function setInput(input: HTMLInputElement, value: string): void {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  it("unlocks with the backup password alone when no passkey is available", async () => {
    const unlockWithBackupPassword = vi.fn(async (_password: string) => {});
    const { container, unmount } = mountLocked(false, {
      backupPasswordSet: true,
      unlockWithBackupPassword
    });
    expect(container.querySelector('[data-testid="unlock-passkey"]')).toBeNull();
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="unlock-backup-toggle"]');
    expect(toggle).not.toBeNull();
    act(() => {
      toggle!.click();
    });
    expect(container.textContent).toContain("Backup password");
    const input = container.querySelector<HTMLInputElement>('[data-testid="unlock-password"]')!;
    act(() => {
      setInput(input, "Backup-Pass-1234");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="unlock-submit"]')!.click();
    });
    expect(unlockWithBackupPassword).toHaveBeenCalledWith("Backup-Pass-1234");
    unmount();
  });

  it("shows the backup password error when the backup unlock is refused", async () => {
    const unlockWithBackupPassword = vi.fn(async () => {
      throw new Error("backupPasswordIncorrect");
    });
    const { container, unmount } = mountLocked(true, {
      backupPasswordSet: true,
      unlockWithBackupPassword
    });
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="unlock-backup-toggle"]');
    expect(toggle).not.toBeNull();
    act(() => {
      toggle!.click();
    });
    const input = container.querySelector<HTMLInputElement>('[data-testid="unlock-password"]')!;
    act(() => {
      setInput(input, "Wrong-Backup-1234");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="unlock-submit"]')!.click();
    });
    expect(container.querySelector('[data-testid="unlock-error"]')?.textContent).toBe("Wrong backup password.");
    unmount();
  });
});

describe("vault document language", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = "en";
  });

  afterEach(() => {
    document.body.innerHTML = "";
    window.localStorage.clear();
    document.documentElement.lang = "";
  });

  it("tracks the locale switch and restores the server lang on unmount", () => {
    const { container, unmount } = mountLocked(false);
    expect(document.documentElement.lang).toBe("en");
    const fr = container.querySelector('[data-testid="locale-toggle-fr"]') as HTMLButtonElement;
    act(() => {
      fr.click();
    });
    expect(document.documentElement.lang).toBe("fr");
    const en = container.querySelector('[data-testid="locale-toggle-en"]') as HTMLButtonElement;
    act(() => {
      en.click();
    });
    expect(document.documentElement.lang).toBe("en");
    unmount();
    expect(document.documentElement.lang).toBe("en");
  });

  it("keeps French after a reload through the stored preference", () => {
    window.localStorage.setItem("vk-vault-locale", "fr");
    const { container, unmount } = mountLocked(false);
    expect(container.querySelector('[data-testid="locale-toggle-fr"]')).not.toBeNull();
    expect(document.documentElement.lang).toBe("fr");
    unmount();
  });
});
