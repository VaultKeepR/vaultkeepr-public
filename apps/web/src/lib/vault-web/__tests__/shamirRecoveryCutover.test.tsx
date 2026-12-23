// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createEmptyVault, createEntry } from "@vaultkeepr/core";
import { ToastProvider } from "@vaultkeepr/ui";
import {
  createFragmentedVault,
  encryptFragmentsForStorage
} from "@vaultkeepr/recovery";

const ACTIVE = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";

const state = vi.hoisted(() => ({
  deviceFragment: null as Uint8Array | null,
  encryptedVaultJson: "",
  lookupIdHash: "",
  chainPayload: null as string | null,
  chainConfig: null as { contractAddress: string } | null
}));

vi.mock("@vaultkeepr/recovery", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vaultkeepr/recovery")>();
  return {
    ...actual,
    getFragmentFromChain: vi.fn(async (_lookupIdHash: string, config: { contractAddress: string }) => {
      state.chainConfig = config;
      return config.contractAddress === ACTIVE ? state.chainPayload : null;
    })
  };
});
vi.mock("@/lib/vault-web/fragmentDeviceStore", () => ({
  getDeviceFragment: vi.fn(async () => state.deviceFragment)
}));
vi.mock("@/lib/vault-web/storeIndexedDb", () => ({
  createIndexedDbVaultStore: () => ({ get: async () => null })
}));
vi.mock("@/lib/vault-web/storageClient", () => ({
  fetchVaultStorage: vi.fn(async () => state.encryptedVaultJson)
}));

import { getFragmentFromChain } from "@vaultkeepr/recovery";
import { VaultLocaleProvider } from "../../../app/vault/i18n";
import { ShamirRecovery } from "../../../app/vault/screens/ShamirRecovery";
import { VaultContext, type VaultContextValue } from "../VaultProvider";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function stubContext(): VaultContextValue {
  return {
    state: { status: "locked", vault: null, error: null, hasStoredVault: true },
    createWithPassword: async () => {},
    saveVault: async () => {}
  } as unknown as VaultContextValue;
}

function base64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

beforeEach(() => {
  state.deviceFragment = null;
  state.encryptedVaultJson = "";
  state.lookupIdHash = "";
  state.chainPayload = null;
  state.chainConfig = null;
  vi.mocked(getFragmentFromChain).mockClear();
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("ShamirRecovery v2 on-chain recovery", () => {
  it("recovers a synthetic v2 on-chain record through the v2 contract config", async () => {
    const recoveryId = "0123456789abcdef0123456789abcdef";
    const syntheticVault = {
      ...createEmptyVault(),
      entries: [createEntry({ url: "https://synthetic.example", username: "synthetic", password: "fixture-password" })]
    };
    const fragmented = await createFragmentedVault(syntheticVault, recoveryId);
    const dist = fragmented.config.distribution;
    state.lookupIdHash = fragmented.lookupIdHash;
    state.deviceFragment = fragmented.fragments[dist.device];
    state.encryptedVaultJson = JSON.stringify({
      ciphertext: fragmented.encryptedVault.ciphertext,
      nonce: fragmented.encryptedVault.nonce,
      commitment: fragmented.encryptedVault.commitment
    });
    const chainPayload = encryptFragmentsForStorage(
      fragmented.fragments,
      recoveryId,
      [dist.smartcontract]
    )[0];
    state.chainPayload = JSON.stringify(chainPayload);

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      version: 5,
      lookupIdHash: fragmented.lookupIdHash,
      vaultCid: "synthetic-vault-cid",
      threshold: 3,
      total: 5,
      partCids: {},
      updatedAt: Date.now()
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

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
            { value: stubContext() },
            React.createElement(ToastProvider, { children: React.createElement(ShamirRecovery, { onBack: () => undefined }) })
          )
        )
      );
    });

    try {
      const setValue = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const input = container.querySelector<HTMLInputElement>('[data-testid="shamir-recovery-input"]')!;
      const contact = container.querySelector<HTMLTextAreaElement>('[data-testid="shamir-contact-input"]')!;
      act(() => {
        setValue(input, recoveryId);
        setValue(contact, base64(fragmented.fragments[dist.contact]));
      });
      await act(async () => {
        container.querySelector<HTMLButtonElement>('[data-testid="shamir-recover"]')!.click();
      });
      for (let i = 0; i < 100 && !container.querySelector('[data-testid="shamir-adopt-entries"]'); i++) {
        await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
      }
      expect(container.querySelector('[data-testid="shamir-adopt-entries"]')?.textContent).toBe("1");
      expect(getFragmentFromChain).toHaveBeenCalledWith(fragmented.lookupIdHash, {
        contractAddress: ACTIVE
      });
      expect(state.chainConfig).toEqual({ contractAddress: ACTIVE });
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });
});
