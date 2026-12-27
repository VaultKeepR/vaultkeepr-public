// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { decryptLegacyLocalValue, encryptLegacyLocalValue } from "@/lib/vault-web/legacyLocalStore";

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x" + "cc".repeat(20);
});
const OWNER = "0x1111111111111111111111111111111111111111";
const TX = "0x" + "ab".repeat(32);
const NEW_CID = "sha256-" + "e".repeat(64);
const OLD_SECRET = "old-claim-secret-placeholder";
const NEW_SECRET = "new-claim-secret-placeholder";

const state = vi.hoisted(() => ({
  chain: { active: false, cid: "" },
  onMine: null as null | (() => void),
  toasts: [] as string[],
  success: true as boolean,
  sent: 0,
  blockNumber: BigInt(1),
  registeredAt: BigInt(1),
  onConfirm: null as null | (() => void),
  arm: null as null | ((input: any) => Promise<any>),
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

vi.mock("viem", async (orig) => ({
  ...(await orig<any>()),
  createPublicClient: () => ({
    getBlockNumber: async () => state.blockNumber++,
    readContract: async ({ functionName }: any) => {
      if (functionName === "getLegacy") {
        return [
          state.chain.cid,
          BigInt(7776000),
          BigInt(604800),
          BigInt(Math.floor(Date.now() / 1000)),
          state.registeredAt,
          state.chain.active,
          false,
          "0x" + "00".repeat(20),
          BigInt(1),
        ];
      }
      if (functionName === "getBeneficiaries") return ["0x" + "22".repeat(20)];
    },
  }),
}));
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
  createVaultSmartAccount: async () => ({
    address: OWNER,
    client: {
      sendUserOperation: async () => {
        state.sent++;
        return "0x" + "01".repeat(32);
      },
      waitForUserOperationReceipt: async () => {
        if (state.success) state.onMine?.();
        return { success: state.success, receipt: { transactionHash: TX, status: "success" } };
      },
    },
  }),
}));
vi.mock("@/lib/legacyArmClient", () => ({ armWebLegacy: (input: any) => state.arm!(input) }));
vi.mock("@/lib/vault-web/webLocalIdentity", () => ({ isValidVaultSecretKey: () => true }));

const CLAIMS = "vaultKeeperLegacyClaims";
const PENDING = "vaultKeeperLegacyPendingClaims";
const BEN = "vaultKeeperLegacyBeneficiaries";
const TEST_KEY = state.vault.masterKey;
const encode = (value: unknown) => encryptLegacyLocalValue(TEST_KEY, value);
const decodeKey = (key: string): any => {
  const raw = store.get(key);
  return raw == null ? null : decryptLegacyLocalValue(TEST_KEY, raw);
};
const dump = () => [...store.entries()].map(([k, v]) => `${k}=${JSON.stringify(decryptLegacyLocalValue(TEST_KEY, v))}`).join("\n");
let root: Root | null = null;
let el: HTMLDivElement | null = null;
let statusOverride: null | (() => any) = null;

async function unmount() {
  if (root) await act(async () => root?.unmount());
  root = null;
  el?.remove();
  el = null;
}

async function mount() {
  const { LegacySwitchPanel } = await import("./LegacySwitchPanel");
  const i18n: any = await import("../i18n");
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  let node: any = React.createElement(LegacySwitchPanel, { premium: { isPremium: true } });
  if (i18n.VaultLocaleProvider) node = React.createElement(i18n.VaultLocaleProvider, null, node);
  await act(async () => {
    root?.render(node);
  });
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
  }
}

beforeAll(async () => {
  await import("./LegacySwitchPanel");
  await import("../i18n");
  await import("@vaultkeepr/legacy");
  await import("@/app/api/legacy/status/route");
}, 240000);

beforeEach(() => {
  vi.useFakeTimers();
  store.clear();
  state.toasts = [];
  state.sent = 0;
  state.blockNumber = BigInt(1);
  state.registeredAt = BigInt(1);
  state.success = true;
  state.onConfirm = null;
  state.chain = { active: false, cid: "" };
  state.onMine = () => {
    state.chain = { active: true, cid: NEW_CID };
  };
  statusOverride = null;
  storage.setItem(BEN, encode([{ id: "b1", label: "Alice", email: "a@b.c" }]));
  state.arm = async (input) => {
    const { registerEnvelopeStrictly } = await import("@vaultkeepr/legacy");
    const claims = [
        {
          label: "Alice",
          address: "0x" + "22".repeat(20),
          secret: NEW_SECRET,
          claimUrl: "https://app.test/legacy/claim#new",
          designatedBy: "email",
        },
      ];
    await input.onEnvelopeReady?.({ envelopeCid: NEW_CID, claims });
    const txHash = await registerEnvelopeStrictly(input.smartAccount, NEW_CID, ["0x" + "22".repeat(20)] as any, 90, 7, input.registration);
    return { envelopeCid: NEW_CID, txHash, claims };
  };
  vi.stubGlobal("fetch", async (url: any) => {
    const target = String(url);
    if (!target.includes("/api/legacy/status")) throw new Error("unexpected fetch " + target);
    if (statusOverride) {
      const r = statusOverride();
      return { ok: r.status === 200, status: r.status, json: async () => r.body };
    }
    const { GET } = await import("@/app/api/legacy/status/route");
    const res: any = await GET({ url: "http://localhost" + target, headers: new Headers() } as any);
    const body = await res.json();
    return { ok: res.status === 200, status: res.status, json: async () => body };
  });
});

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  el?.remove();
  el = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 14; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });
  }
};
const activate = async () => {
  const btn = el!.querySelector('[data-testid="legacy-activate"]') as HTMLButtonElement | null;
  expect(btn).not.toBeNull();
  await act(async () => {
    btn!.click();
  });
  await settle();
};

describe("arming claims persistence with the real status route", () => {
  it("saves the new links and announces armed when the chain confirms the new CID", async () => {
    await mount();
    await activate();
    expect(state.sent).toBe(1);
    expect(dump()).toContain(NEW_SECRET);
    expect(state.toasts.join("|")).toMatch(/armed/i);
  });

  it("removes only the reverted attempt and keeps the accepted active link", async () => {
    const currentCid = "sha256-" + "0".repeat(64);
    storage.setItem(CLAIMS, encode({
      [OWNER]: {
        envelopeCid: currentCid,
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "current" }],
      },
    }));
    await mount();
    state.chain = { active: true, cid: currentCid };
    state.success = false;
    await activate();
    expect(dump()).toContain(OLD_SECRET);
    expect(dump()).not.toContain(NEW_SECRET);
    expect(el!.querySelector('[data-testid^="legacy-claim-copy-"]')).not.toBeNull();
  });

  it("keeps the new links durably pending while the read node lags", async () => {
    let minedAt = 0;
    state.onMine = () => {
      state.chain = { active: true, cid: NEW_CID };
      minedAt = Date.now();
    };
    statusOverride = () => {
      const seen = minedAt > 0 && Date.now() - minedAt > 20000;
      return { status: 200, body: { configured: true, active: seen, envelopeCid: seen ? NEW_CID : null } };
    };
    await mount();
    await activate();
    expect(dump()).toContain(NEW_SECRET);
  });

  it("keeps the new links durably pending when the status route answers 500", async () => {
    let mined = false;
    state.onMine = () => {
      state.chain = { active: true, cid: NEW_CID };
      mined = true;
    };
    statusOverride = () => (mined ? { status: 500, body: {} } : { status: 200, body: { configured: true, active: false } });
    await mount();
    await activate();
    expect(dump()).toContain(NEW_SECRET);
  });

  it("keeps old links untouched and stores the new ones as pending when status points elsewhere", async () => {
    let mined = false;
    state.onMine = () => {
      state.chain = { active: true, cid: NEW_CID };
      mined = true;
    };
    storage.setItem(
      CLAIMS,
      encode({
        [OWNER.toLowerCase()]: {
          envelopeCid: "sha256-old",
          createdAt: 1,
          claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "u" }],
        },
      }),
    );
    statusOverride = () =>
      mined
        ? { status: 200, body: { configured: true, active: true, envelopeCid: "sha256-old" } }
        : { status: 200, body: { configured: true, active: false, envelopeCid: "" } };
    await mount();
    await activate();
    const active = decodeKey(CLAIMS)[OWNER.toLowerCase()];
    expect(active.claims[0].secret).toBe(OLD_SECRET);
    expect(JSON.stringify(decodeKey(PENDING) ?? "{}")).toContain(NEW_SECRET);
    expect(state.toasts.join("|")).not.toMatch(/armed/i);
  });

  it("never shows pending heir links while the status says inactive", async () => {
    const cid = "sha256-" + "d".repeat(64);
    storage.setItem(
      PENDING,
      encode({
        [OWNER.toLowerCase()]: {
          [cid]: {
            envelopeCid: cid,
            createdAt: 1,
            claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: NEW_SECRET, claimUrl: "u" }],
          },
        },
      }),
    );
    await mount();
    expect(el!.querySelector('[data-testid^="legacy-claim-copy-"]')).toBeNull();
    expect(JSON.stringify(decodeKey(PENDING))).toContain(NEW_SECRET);
  });

  it("does not overwrite active links when a stale status read returns an older pending CID", async () => {
    const oldCid = "sha256-" + "1".repeat(64);
    const currentCid = "sha256-" + "2".repeat(64);
    storage.setItem(CLAIMS, encode({
      [OWNER.toLowerCase()]: {
        envelopeCid: currentCid,
        createdAt: 2,
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "current" }],
      },
    }));
    storage.setItem(PENDING, encode({
      [OWNER.toLowerCase()]: {
        [oldCid]: {
          envelopeCid: oldCid,
          createdAt: 1,
          claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: NEW_SECRET, claimUrl: "stale" }],
        },
      },
    }));
    storage.setItem("vk-legacy-observation:" + OWNER, encode({
      blockNumber: 8, registeredAt: 12, active: true, envelopeCid: currentCid,
    }));
    statusOverride = () => ({ status: 200, body: { configured: true, active: true, envelopeCid: oldCid, blockNumber: 7, registeredAt: 10 } });
    await mount();
    const active = decodeKey(CLAIMS)[OWNER.toLowerCase()];
    expect(active.envelopeCid).toBe(currentCid);
    expect(active.claims[0].secret).toBe(OLD_SECRET);
    expect(JSON.stringify(decodeKey(CLAIMS))).not.toContain(NEW_SECRET);
  });

  it("hides the stored active link when the chain says the legacy is inactive", async () => {
    const cid = "sha256-" + "3".repeat(64);
    storage.setItem(CLAIMS, encode({
      [OWNER.toLowerCase()]: {
        envelopeCid: cid,
        createdAt: 1,
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "u" }],
      },
    }));
    await mount();
    expect(el!.querySelector('[data-testid^="legacy-claim-copy-"]')).toBeNull();
  });

  it("promotes the newer pending envelope once the chain confirms its CID", async () => {
    const oldCid = "sha256-" + "4".repeat(64);
    const newCid = "sha256-" + "5".repeat(64);
    storage.setItem(CLAIMS, encode({
      [OWNER.toLowerCase()]: {
        envelopeCid: oldCid,
        createdAt: 1,
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "old" }],
      },
    }));
    storage.setItem(PENDING, encode({
      [OWNER.toLowerCase()]: {
        [newCid]: {
          envelopeCid: newCid,
          createdAt: 2,
          claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: NEW_SECRET, claimUrl: "new" }],
        },
      },
    }));
    state.chain = { active: true, cid: newCid };
    await mount();
    const active = decodeKey(CLAIMS)[OWNER.toLowerCase()];
    expect(active.envelopeCid).toBe(newCid);
    expect(active.claims[0].secret).toBe(NEW_SECRET);
    expect(el!.querySelector('[data-testid^="legacy-claim-copy-"]')).not.toBeNull();
  });

  it("ignores an older pending match from a lagging status read and promotes the newer CID later", async () => {
    const oldCid = "sha256-" + "6".repeat(64);
    const newCid = "sha256-" + "7".repeat(64);
    storage.setItem(PENDING, encode({
      [OWNER.toLowerCase()]: {
        [oldCid]: {
          envelopeCid: oldCid,
          createdAt: 1,
          claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "old" }],
        },
        [newCid]: {
          envelopeCid: newCid,
          createdAt: 2,
          claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: NEW_SECRET, claimUrl: "new" }],
        },
      },
    }));
    storage.setItem("vk-legacy-observation:" + OWNER, encode({
      blockNumber: 8, registeredAt: 12, active: true, envelopeCid: newCid,
    }));
    statusOverride = () => ({ status: 200, body: { configured: true, active: true, envelopeCid: oldCid, blockNumber: 7, registeredAt: 10 } });
    await mount();
    expect(localStorage.getItem(CLAIMS)).toBeNull();
    await unmount();
    statusOverride = () => ({ status: 200, body: { configured: true, active: true, envelopeCid: newCid, blockNumber: 9, registeredAt: 12 } });
    await mount();
    const active = decodeKey(CLAIMS)[OWNER.toLowerCase()];
    expect(active.envelopeCid).toBe(newCid);
  });

  it("keeps the active controls after one inactive observation and then shows a new registration", async () => {
    const currentCid = "sha256-" + "a".repeat(64);
    state.chain = { active: true, cid: currentCid };
    state.onMine = () => { state.chain = { active: false, cid: "" }; };
    await mount();
    await act(async () => { state.onConfirm?.(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(el!.querySelector('[data-testid="legacy-revoke"]')).not.toBeNull();

    state.registeredAt++;
    state.chain = { active: true, cid: NEW_CID };
    await settle();
    expect(el!.querySelector('[data-testid="legacy-revoke"]')).not.toBeNull();
    expect(el!.querySelector('[data-testid="legacy-switch-error"]')).toBeNull();
  });

  it("preserves an unknown pending secret and its beneficiaries after confirmed revocation", async () => {
    const orphanCid = "sha256-" + "8".repeat(64);
    const currentCid = "sha256-" + "9".repeat(64);
    storage.setItem(PENDING, encode({
      [OWNER.toLowerCase()]: {
        [orphanCid]: {
          envelopeCid: orphanCid,
          createdAt: 1,
          claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: NEW_SECRET, claimUrl: "orphan" }],
        },
      },
    }));
    storage.setItem(CLAIMS, encode({
      [OWNER.toLowerCase()]: {
        envelopeCid: currentCid,
        createdAt: 2,
        claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: OLD_SECRET, claimUrl: "current" }],
      },
    }));
    state.chain = { active: true, cid: currentCid };
    state.onMine = () => { state.chain = { active: false, cid: "" }; };
    await mount();
    await act(async () => { state.onConfirm?.(); });
    await settle();
    expect(decodeKey(BEN)).toHaveLength(1);
    expect(JSON.stringify(decodeKey(PENDING))).toContain(NEW_SECRET);
    expect(el!.querySelector('[data-testid="legacy-revoke"]')).toBeNull();
  });
});
