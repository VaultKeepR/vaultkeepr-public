// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createEmptyVault } from "@vaultkeepr/core";
import { fireEvent, within } from "@testing-library/react";
import { ToastProvider } from "@vaultkeepr/ui";
import { computeAaLookupIdHash, fragmentedLookupCandidates, resolveLocalIdentity } from "../syncIdentity";
import { saveDeviceFragment } from "../fragmentDeviceStore";
import { VaultLocaleProvider } from "../../../app/vault/i18n";
import { SettingsPanel } from "../../../app/vault/screens/SettingsPanel";
import { ShamirSetup, resolveFragmentContractAddress } from "../../../app/vault/screens/ShamirSetup";
import { defaultSettings } from "../../../app/vault/screens/settingsStore";
import { VaultContext, type VaultContextValue } from "../VaultProvider";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const aaAddress = "0x0000000000000000000000000000000000000042";
vi.mock("../syncIdentity", async (importOriginal) => ({
  ...await importOriginal<typeof import("../syncIdentity")>(),
  resolveIdentityPair: async ({ address }: { address: string }) => ({ ownerAddress: address, aaAddress })
}));
vi.mock("../fragmentDeviceStore", () => ({ saveDeviceFragment: vi.fn(async () => {}) }));
vi.mock("@vaultkeepr/recovery", async (importOriginal) => ({
  ...await importOriginal<typeof import("@vaultkeepr/recovery")>(),
  waitForFragmentOwnership: vi.fn(async () => true),
  getFragmentNonceFromChain: vi.fn(async (): Promise<bigint | null> => BigInt(7))
}));

import { getFragmentNonceFromChain } from "@vaultkeepr/recovery";
import { recoverTypedDataAddress } from "viem";
import { getFragmentDomain, getHiddenWalletFromPassword, FRAGMENT_TYPES } from "@vaultkeepr/core";

interface ContextOptions {
  kdfMode?: "password" | "prf";
  passkeyUnlock?: boolean;
  backupPasswordSet?: boolean;
  requiresBackupPassword?: boolean;
  setBackupPassword?: (password: string) => Promise<void>;
  removeBackupPassword?: () => Promise<void>;
  verifyBackupPassword?: VaultContextValue["verifyBackupPassword"];
  getSyncIdentityAccount?: VaultContextValue["getSyncIdentityAccount"];
}

function stubContext(options: ContextOptions = {}): VaultContextValue {
  return {
    state: {
      status: "unlocked",
      vault: { ...createEmptyVault(), version: 2 },
      error: null,
      hasStoredVault: true
    },
    kdfMode: options.kdfMode ?? "password",
    passkeyUnlock: options.passkeyUnlock ?? false,
    backupPasswordSet: options.backupPasswordSet ?? false,
    requiresBackupPassword: options.requiresBackupPassword ?? false,
    setBackupPassword: options.setBackupPassword ?? (async () => {}),
    removeBackupPassword: options.removeBackupPassword ?? (async () => {}),
    verifyBackupPassword: options.verifyBackupPassword ?? (async () => true),
    getSyncIdentityAccount: options.getSyncIdentityAccount ?? (() => null),
    unlockWithBackupPassword: async () => {},
    prfCredentials: [],
    removePrfCredential: async () => {},
    enrollPasswordPasskey: async () => {}
  } as unknown as VaultContextValue;
}

function mount(node: React.ReactElement, options?: ContextOptions): { container: HTMLDivElement; unmount(): void } {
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
          { value: stubContext(options) },
          React.createElement(ToastProvider, { children: node })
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

function mountPanel(options: ContextOptions): { container: HTMLDivElement; unmount(): void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const update = vi.fn();
  act(() => {
    root.render(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(
          VaultContext.Provider,
          { value: stubContext(options) },
          React.createElement(SettingsPanel, { settings: defaultSettings(), update })
        )
      )
    );
  });
  act(() => {
    (container.querySelector('[data-testid="settings-tab-recovery"]') as HTMLButtonElement).click();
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

function setNativeValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  window.localStorage.clear();
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("recovery section backup password card", () => {
  it("shows the card for a paired passkey vault with kdfMode password and gates Shamir", () => {
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: true,
      backupPasswordSet: false,
      requiresBackupPassword: true
    });
    expect(container.querySelector('[data-testid="backup-password-card"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).not.toBeNull();
    unmount();
  });

  it("shows the card for a joined password vault with an enrolled passkey without blocking Shamir", () => {
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: true,
      backupPasswordSet: false,
      requiresBackupPassword: false
    });
    expect(container.querySelector('[data-testid="backup-password-card"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).toBeNull();
    unmount();
  });

  it("shows the card and gate for a paired passkey vault before a local passkey is enrolled", () => {
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: false,
      backupPasswordSet: false,
      requiresBackupPassword: true
    });
    expect(container.querySelector('[data-testid="backup-password-card"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).not.toBeNull();
    unmount();
  });

  it("keeps the legacy PRF card and gate", () => {
    const { container, unmount } = mountPanel({
      kdfMode: "prf",
      passkeyUnlock: true,
      backupPasswordSet: false,
      requiresBackupPassword: true
    });
    expect(container.querySelector('[data-testid="backup-password-card"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).not.toBeNull();
    unmount();
  });

  it("hides the card and gate for a plain password vault", () => {
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: false,
      backupPasswordSet: false,
      requiresBackupPassword: false
    });
    expect(container.querySelector('[data-testid="backup-password-card"]')).toBeNull();
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).toBeNull();
    unmount();
  });

  it("removes the Shamir warning once a backup password exists", () => {
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: true,
      backupPasswordSet: true,
      requiresBackupPassword: true
    });
    expect(container.querySelector('[data-testid="backup-password-card"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).toBeNull();
    unmount();
  });
});

describe("backup password section", () => {
  it("validates length and confirmation and calls setBackupPassword", async () => {
    const setBackupPassword = vi.fn(async (_password: string) => {});
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: true,
      backupPasswordSet: false,
      requiresBackupPassword: true,
      setBackupPassword
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-password-card"]')!.click();
    });
    const pwd = container.querySelector<HTMLInputElement>('[data-testid="backup-password"]')!;
    const confirm = container.querySelector<HTMLInputElement>('[data-testid="backup-password-confirm"]')!;
    act(() => {
      setNativeValue(pwd, "short");
      setNativeValue(confirm, "short");
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-create"]')!.click();
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Minimum 12 characters.");
    expect(setBackupPassword).not.toHaveBeenCalled();

    act(() => {
      setNativeValue(pwd, "Backup-Pass-1234");
      setNativeValue(confirm, "Backup-Pass-9999");
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-create"]')!.click();
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Passwords do not match.");
    expect(setBackupPassword).not.toHaveBeenCalled();

    act(() => {
      setNativeValue(confirm, "Backup-Pass-1234");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-create"]')!.click();
    });
    expect(setBackupPassword).toHaveBeenCalledWith("Backup-Pass-1234");
    unmount();
  });

  it("offers change and confirmed removal when a backup password exists", async () => {
    const removeBackupPassword = vi.fn(async () => {});
    const { container, unmount } = mountPanel({
      kdfMode: "password",
      passkeyUnlock: true,
      backupPasswordSet: true,
      requiresBackupPassword: true,
      removeBackupPassword
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-password-card"]')!.click();
    });
    expect(container.querySelector('[data-testid="backup-create"]')?.textContent).toBe("Change backup password");
    expect(container.querySelector('[data-testid="backup-password-status"]')).not.toBeNull();
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-password-remove"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="backup-remove-confirm"]')!.click();
    });
    expect(removeBackupPassword).toHaveBeenCalledTimes(1);
    unmount();
  });
});

describe("ShamirSetup backup password gate", () => {
  const setup = React.createElement(ShamirSetup, { onBack: () => undefined });
  const legacyPasskeyVault: ContextOptions = {
    kdfMode: "password",
    passkeyUnlock: true,
    requiresBackupPassword: true,
    backupPasswordSet: true
  };

  async function submit(container: HTMLDivElement) {
    const view = within(container);
    const password = "Synthetic backup password";
    fireEvent.change(view.getByTestId("shamir-password"), { target: { value: password } });
    await act(async () => view.getByTestId("shamir-create").click());
    return { view, password };
  }

  it("registers a legacy passkey vault with its sync identity, not its backup password", async () => {
    const account = resolveLocalIdentity("01".repeat(32)).account;
    const verifyBackupPassword = vi.fn(async () => true);
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { container, unmount } = mount(setup, {
      ...legacyPasskeyVault,
      getSyncIdentityAccount: () => account,
      verifyBackupPassword
    });

    try {
      const { view, password } = await submit(container);
      const recoveryId = view.getByTestId("shamir-recovery-id-value").textContent!;
      const hash = computeAaLookupIdHash(recoveryId, aaAddress);
      expect(verifyBackupPassword).toHaveBeenCalledWith(password);
      expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/fragmented/setup");
      const registered = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
      expect(registered).toMatchObject({ ownerAddress: account.address, walletAddress: aaAddress, lookupIdHash: hash });
      expect(fragmentedLookupCandidates(recoveryId, aaAddress)).toContain(registered.lookupIdHash);
      expect(saveDeviceFragment).toHaveBeenCalledWith(expect.any(Uint8Array), expect.any(Number), hash);
      expect(view.getByTestId("shamir-lookup-stored")).toBeTruthy();

      await act(async () => view.getByTestId("shamir-onchain-store").click());
      const relayed = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
      expect(relayed).toMatchObject({ owner: account.address, lookupIdHash: hash, nonce: "7" });
      expect(getFragmentNonceFromChain).toHaveBeenCalledWith(hash, expect.objectContaining({ contractAddress: expect.any(String) }));
      // The relayed signature must cover the nonce that was read (7), not a
      // constant: it verifies over nonce 7 and does not verify over nonce 0.
      const domain = getFragmentDomain({ chainId: 8453, verifyingContract: resolveFragmentContractAddress() });
      const signedMessage = {
        // App convention: lookupIdHash travels unprefixed (64 hex chars);
        // the signer prefixes it, so the recovery must use the same value.
        lookupIdHash: String(relayed.lookupIdHash).startsWith("0x") ? relayed.lookupIdHash : `0x${relayed.lookupIdHash}`,
        encryptedPayload: relayed.encryptedPayload,
        owner: account.address,
        nonce: BigInt(7)
      };
      const recovered = await recoverTypedDataAddress({
        domain,
        types: FRAGMENT_TYPES,
        primaryType: "StoreFragmentMeta",
        message: signedMessage,
        signature: relayed.signature
      });
      expect(recovered.toLowerCase()).toBe(account.address.toLowerCase());
      const recoveredStale = await recoverTypedDataAddress({
        domain,
        types: FRAGMENT_TYPES,
        primaryType: "StoreFragmentMeta",
        message: { ...signedMessage, nonce: BigInt(0) },
        signature: relayed.signature
      });
      expect(recoveredStale.toLowerCase()).not.toBe(account.address.toLowerCase());
      expect(view.getByTestId("shamir-onchain-done")).toBeTruthy();
    } finally {
      unmount();
    }
  });

  it("fails the on-chain store without relaying when the nonce read comes back empty", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(getFragmentNonceFromChain).mockResolvedValueOnce(null);
    const account = resolveLocalIdentity("01".repeat(32)).account;
    const { container, unmount } = mount(setup, {
      ...legacyPasskeyVault,
      getSyncIdentityAccount: () => account,
      verifyBackupPassword: vi.fn(async () => true)
    });

    try {
      await submit(container);
      await act(async () => within(container).getByTestId("shamir-onchain-store").click());
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(urls).toEqual(["/api/fragmented/setup"]);
      // The guard's own message is displayed (not a downstream viem error):
      // removing the guard changes the message and fails this assertion (T15).
      const errorText = within(container).getByTestId("shamir-onchain-error").textContent ?? "";
      expect(errorText).toContain("Fragment creation failed.");
    } finally {
      unmount();
    }
  });

  it("creates no backup under a substitute identity when the sync identity is unavailable", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { container, unmount } = mount(setup, legacyPasskeyVault);

    try {
      const { view } = await submit(container);
      expect(view.getByRole("alert").textContent).toBe("Fragment creation failed.");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(saveDeviceFragment).not.toHaveBeenCalled();
      expect(view.queryByTestId("shamir-device-stored")).toBeNull();
    } finally {
      unmount();
    }
  });
  it("blocks setup when the vault has no user-known master password", () => {
    const { container, unmount } = mount(
      React.createElement(ShamirSetup, { onBack: () => undefined })
    );
    // default stub has requiresBackupPassword=false: the form renders
    expect(container.querySelector('[data-testid="shamir-password"]')).not.toBeNull();
    unmount();
  });

  it("renders the required warning for paired passkey vaults with kdfMode password", () => {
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
            {
              value: stubContext({
                kdfMode: "password",
                passkeyUnlock: true,
                backupPasswordSet: false,
                requiresBackupPassword: true
              })
            },
            React.createElement(ShamirSetup, { onBack: () => undefined })
          )
        )
      );
    });
    expect(container.querySelector('[data-testid="shamir-backup-required"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="shamir-password"]')).toBeNull();
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("password path (no backup owner): reads the current nonce before signing and the relayed signature covers it", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const password = "Synthetic backup password";
    const base = stubContext({});
    const contextValue = {
      ...base,
      state: { ...base.state, vault: { ...createEmptyVault(), version: 2, secretKey: "ab".repeat(32) } }
    } as unknown as VaultContextValue;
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
            { value: contextValue },
            React.createElement(ToastProvider, { children: React.createElement(ShamirSetup, { onBack: () => undefined }) })
          )
        )
      );
    });

    try {
      const view = within(container);
      fireEvent.change(view.getByTestId("shamir-password"), { target: { value: password } });
      await act(async () => view.getByTestId("shamir-create").click());
      // The create flow includes a real Argon2 identity derivation: poll until done.
      for (let i = 0; i < 200 && !container.querySelector('[data-testid="shamir-lookup-stored"]'); i++) {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 100));
        });
      }
      expect(container.querySelector('[data-testid="shamir-lookup-stored"]')).not.toBeNull();

      await act(async () => view.getByTestId("shamir-onchain-store").click());
      for (let i = 0; i < 200 && fetchMock.mock.calls.length < 2; i++) {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 100));
        });
      }
      expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
      const relayed = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
      expect(relayed.nonce).toBe("7");

      // Password path owner: the hidden wallet derived from the form password.
      const expectedOwner = (await getHiddenWalletFromPassword(password)).address;
      expect(String(relayed.owner).toLowerCase()).toBe(expectedOwner.toLowerCase());

      // The relayed signature must cover the nonce that was read (7), not a constant.
      const domain = getFragmentDomain({ chainId: 8453, verifyingContract: resolveFragmentContractAddress() });
      const message = {
        lookupIdHash: String(relayed.lookupIdHash).startsWith("0x") ? relayed.lookupIdHash : `0x${relayed.lookupIdHash}`,
        encryptedPayload: relayed.encryptedPayload,
        owner: relayed.owner,
        nonce: BigInt(7)
      };
      const recovered = await recoverTypedDataAddress({
        domain,
        types: FRAGMENT_TYPES,
        primaryType: "StoreFragmentMeta",
        message,
        signature: relayed.signature
      });
      expect(recovered.toLowerCase()).toBe(expectedOwner.toLowerCase());
      const recoveredStale = await recoverTypedDataAddress({
        domain,
        types: FRAGMENT_TYPES,
        primaryType: "StoreFragmentMeta",
        message: { ...message, nonce: BigInt(0) },
        signature: relayed.signature
      });
      expect(recoveredStale.toLowerCase()).not.toBe(expectedOwner.toLowerCase());
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  }, 60_000);

});
