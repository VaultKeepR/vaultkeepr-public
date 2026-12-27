// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { decryptLegacyLocalValue, encryptLegacyLocalValue } from "@/lib/vault-web/legacyLocalStore";

const OWNER = "0x1111111111111111111111111111111111111111";
const TX = "0x" + "ab".repeat(32);
const OLD_SECRET = "old-claim-secret-placeholder";
const NEW_SECRET = "new-claim-secret-placeholder";

const state = vi.hoisted(() => ({
  active: true,
  envelopeCid: "pending:legacy",
  toasts: [] as string[],
  onConfirm: null as null | (() => void),
  arm: null as null | ((input: any) => Promise<any>),
  revoke: (async () => TX) as () => Promise<string | null>,
  vault: {
    state: { status: "unlocked", vault: { secretKey: "a".repeat(64) }, kdfMode: "password" },
    walletAddress: "0x1111111111111111111111111111111111111111",
    masterKey: new Uint8Array(32),
    remoteCid: "bafyvault",
    kdfMode: "password",
    getSyncIdentityAccount: () => ({
      address: "0x1111111111111111111111111111111111111111",
      signMessage: async () => "0xsig",
    }),
  },
}));

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, String(value));
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
  clear: () => store.clear(),
  key: (index: number) => [...store.keys()][index] ?? null,
  get length() {
    return store.size;
  },
};
Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@vaultkeepr/ui", () => ({
  Button: ({ children, ...props }: Record<string, unknown>) =>
    React.createElement("button", props, children as React.ReactNode),
  ConfirmDialog: (props: { onConfirm?: () => void }) => {
    state.onConfirm = props.onConfirm ?? null;
    return null;
  },
  Input: (props: Record<string, unknown>) => React.createElement("input", props),
  SectionHeader: ({ title }: { title: string }) => React.createElement("h2", null, title),
  useToasts: () => ({ push: (message: string) => state.toasts.push(message) }),
}));
vi.mock("@/lib/vault-web/useVault", () => ({ useVault: () => state.vault }));
vi.mock("@vaultkeepr/smart-account", () => ({
  computeSmartAccountAddress: async () => OWNER,
  createVaultSmartAccount: async () => ({ address: OWNER, client: {} }),
}));
vi.mock("@vaultkeepr/legacy", () => ({
  isLegacyContractConfigured: () => true,
  isPlaceholderEnvelopeCid: (cid: string | null | undefined) =>
    typeof cid === "string" && cid.toLowerCase().startsWith("pending:"),
  revokeLegacyOnChain: () => state.revoke(),
  sendHeartbeatOnChain: async () => TX,
}));
vi.mock("@/lib/legacyArmClient", () => ({ armWebLegacy: (input: any) => state.arm!(input) }));
vi.mock("@/lib/vault-web/webLocalIdentity", () => ({ isValidVaultSecretKey: () => true }));

const TEST_KEY = state.vault.masterKey;
const encode = (value: unknown) => encryptLegacyLocalValue(TEST_KEY, value);
const decodeKey = (key: string): any => {
  const raw = store.get(key);
  return raw == null ? null : decryptLegacyLocalValue(TEST_KEY, raw);
};

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  store.clear();
  state.active = true;
  state.envelopeCid = "pending:legacy";
  state.toasts = [];
  state.revoke = async () => TX;
  state.arm = null;
  localStorage.setItem(
    "vaultKeeperLegacyClaims",
    encode({
      [OWNER.toLowerCase()]: {
        envelopeCid: "sha256-old",
        createdAt: 1,
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "u" }],
      },
    }),
  );
  localStorage.setItem(
    "vaultKeeperLegacyBeneficiaries",
    encode([{ id: "b1", label: "Alice", email: "a@b.c" }]),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ configured: true, active: state.active, envelopeCid: state.envelopeCid, blockNumber: 1, registeredAt: 1 }),
    })),
  );
});

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  container?.remove();
  container = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const dump = () => [...store.entries()].map(([k, v]) => `${k}=${JSON.stringify(decryptLegacyLocalValue(TEST_KEY, v))}`).join("\n");
const rawDump = () => [...store.entries()].map(([k, v]) => `${k}=${v}`).join("\n");
const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });
  }
};

async function mount() {
  const { LegacySwitchPanel } = await import("./LegacySwitchPanel");
  const i18n: any = await import("../i18n");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  let node: any = React.createElement(LegacySwitchPanel, { premium: { isPremium: true } });
  if (i18n.VaultLocaleProvider) node = React.createElement(i18n.VaultLocaleProvider, null, node);
  await act(async () => {
    root?.render(node);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
}

describe("LegacySwitchPanel receipt and confirmation guards", () => {
  it("keeps claim links and beneficiaries when revoke is not confirmed inactive", async () => {
    await mount();
    await act(async () => {
      state.onConfirm?.();
    });
    await settle();
    expect(dump()).toContain(OLD_SECRET);
    expect(dump()).toContain("Alice");
  });

  it("does not overwrite links or announce armed when status still points to another envelope", async () => {
    state.arm = async (input) => {
      const prepared = {
        envelopeCid: "sha256-new",
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: NEW_SECRET, claimUrl: "u" }],
      };
      await input.onEnvelopeReady(prepared);
      return { ...prepared, txHash: TX };
    };
    await mount();
    const rearm = container!.querySelector('[data-testid="legacy-migration-rearm"]') as HTMLButtonElement | null;
    expect(rearm).not.toBeNull();
    await act(async () => {
      rearm!.click();
    });
    await settle();
    const active = decodeKey("vaultKeeperLegacyClaims")[OWNER.toLowerCase()];
    expect(active.claims[0].secret).toBe(OLD_SECRET);
    const pending = decodeKey("vaultKeeperLegacyPendingClaims")[OWNER.toLowerCase()];
    expect(pending["sha256-new"].claims[0].secret).toBe(NEW_SECRET);
    expect(dump()).toContain(OLD_SECRET);
    expect(rawDump()).not.toContain(OLD_SECRET);
    expect(rawDump()).not.toContain(NEW_SECRET);
    expect(state.toasts.join("|")).not.toMatch(/armed|armé|activated/i);
  });

  it("does not overwrite links when the registration transaction is refused", async () => {
    state.arm = async () => {
      throw new Error("legacyErrorActivation");
    };
    await mount();
    const rearm = container!.querySelector('[data-testid="legacy-migration-rearm"]') as HTMLButtonElement | null;
    await act(async () => {
      rearm!.click();
    });
    await settle();
    expect(dump()).toContain(OLD_SECRET);
    expect(state.toasts.join("|")).not.toMatch(/armed|armé|activated/i);
  });
});
