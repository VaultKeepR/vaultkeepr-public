// @vitest-environment jsdom
// Regression tests for the LegacySwitchPanel state model: an operation outlives the panel on the same account,
// and a reorg or an absurd block height cannot durably hide the active heir link.
// Real panel + armWebLegacy stand-in (same call order as the client) + real status route + real register helper.
// Faked: bundler, RPC reads, envelope upload answer.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { decryptLegacyLocalValue, encryptLegacyLocalValue } from "@/lib/vault-web/legacyLocalStore";

vi.hoisted(() => { process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS = "0x" + "cc".repeat(20); });
const OWNER = "0x1111111111111111111111111111111111111111";
const HASH = "0x" + "ab".repeat(32);
const state = vi.hoisted(() => ({
  chain: { active: false, cid: "" },
  blockNumber: BigInt(20),
  registrationTime: BigInt(50),
  readBlock: null as bigint | null,
  lastCid: "", uploadStatus: 200, n: 0, sessionRevision: 0,
  send: async (_params?: { account?: { signUserOperation(): Promise<string> } }): Promise<string> => "0x",
  useKernel: false,
  receipt: async (): Promise<any> => ({}),
  toasts: [] as string[],
  onConfirm: null as null | (() => void),
  vault: {
    state: { status: "unlocked", vault: { secretKey: "a".repeat(64) }, kdfMode: "password" },
    walletAddress: "0x1111111111111111111111111111111111111111",
    masterKey: new Uint8Array(32).fill(7), remoteCid: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi", kdfMode: "password",
    getSessionRevision: (): number => state.sessionRevision,
    getSyncIdentityAccount: () => ({ address: "0x1111111111111111111111111111111111111111", signMessage: async () => "0x" + "5".repeat(130) }),
  },
}));
const store = new Map<string, string>();
const storage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; },
};
Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("viem", async (orig) => ({
  ...(await orig<any>()),
  createPublicClient: () => ({
    getBlockNumber: async () => state.readBlock ?? state.blockNumber++,
    readContract: async ({ functionName }: any) => {
      if ((state.chain as any).fail) throw new Error("rpc down");
      if (functionName === "getLegacy") return [state.chain.cid, BigInt(7776000), BigInt(604800), BigInt(Math.floor(Date.now() / 1000)), state.chain.active ? state.registrationTime : BigInt(0), state.chain.active, false, "0x" + "00".repeat(20), BigInt(1)];
      if (functionName === "getBeneficiaries") return ["0x" + "22".repeat(20)];
    },
  }),
}));
vi.mock("@vaultkeepr/ui", () => ({
  Button: ({ children, variant, size, loading, ...props }: any) => React.createElement("button", props, children),
  ConfirmDialog: (p: any) => { state.onConfirm = p.onConfirm; return null; },
  Input: (props: any) => React.createElement("input", props),
  SectionHeader: ({ title }: any) => React.createElement("h2", null, title),
  useToasts: () => ({ push: (m: string) => state.toasts.push(m) }),
}));
vi.mock("@/lib/vault-web/useVault", () => ({ useVault: () => state.vault }));
vi.mock("@vaultkeepr/smart-account", () => ({
  computeSmartAccountAddress: async () => (state as any).owner ?? OWNER,
  createVaultSmartAccount: async () => ({
    address: OWNER,
    client: {
      ...(state.useKernel && { account: { signUserOperation: async () => "0xsigned" } }),
      sendUserOperation: (params: Parameters<typeof state.send>[0]) => state.send(params),
      waitForUserOperationReceipt: () => state.receipt(),
    },
  }),
}));
// armWebLegacy stand-in with the candidate's exact order: upload, onEnvelopeReady, then the real strict register helper.
vi.mock("@/lib/legacyArmClient", () => ({ armWebLegacy: async (input: any) => {
  if (state.uploadStatus !== 200) throw new Error("legacyErrorEnvelopeUpload");
  state.n++;
  const envelopeCid = "sha256-" + String(state.n).padStart(64, "a");
  state.lastCid = envelopeCid;
  const claims = [{ label: "Alice", email: "a@b.co", address: "0x" + "22".repeat(20), designatedBy: "email", claimUrl: "https://app.test/legacy/claim#probe" + state.n }];
  await (state as any).beforeReady?.();
  await input.onEnvelopeReady?.({ envelopeCid, claims });
  const { registerEnvelopeStrictly } = await import("@vaultkeepr/legacy");
  const txHash = await registerEnvelopeStrictly(input.smartAccount, envelopeCid, ["0x" + "22".repeat(20)] as any, 90, 7, input.registration);
  return { envelopeCid, txHash, claims };
} }));
vi.mock("@/lib/vault-web/webLocalIdentity", () => ({ isValidVaultSecretKey: () => true }));

const CLAIMS = "vaultKeeperLegacyClaims", PENDING = "vaultKeeperLegacyPendingClaims", BEN = "vaultKeeperLegacyBeneficiaries";
const TEST_KEY = state.vault.masterKey;
const encode = (value: unknown) => encryptLegacyLocalValue(TEST_KEY, value);
const decodeKey = (key: string): any => {
  const raw = store.get(key);
  return raw == null ? null : decryptLegacyLocalValue(TEST_KEY, raw);
};
const dump = () => [...store.entries()].map(([k, v]) => `${k}=${JSON.stringify(decryptLegacyLocalValue(TEST_KEY, v))}`).join("\n");
const urls = (cid: string): string[] => {
  const all = decodeKey(CLAIMS) ?? {}, pend = decodeKey(PENDING) ?? {};
  const c = all[OWNER], p = pend[OWNER]?.[cid];
  return [...(c?.envelopeCid === cid ? c.claims : []), ...(p?.claims ?? [])].map((x: any) => x.claimUrl);
};
type Tab = { root: Root; el: HTMLDivElement; confirm: () => void };
let tabs: Tab[] = [];
let statusLog: string[] = [];
const tick = async (n: number, ms: number) => { for (let i = 0; i < n; i++) await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const settle = () => tick(16, 3500);
async function open(): Promise<Tab> {
  const { LegacySwitchPanel } = await import("@/app/vault/screens/LegacySwitchPanel");
  const i18n: any = await import("@/app/vault/i18n");
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el);
  let node: any = React.createElement(LegacySwitchPanel, { premium: { isPremium: true } });
  if (i18n.VaultLocaleProvider) node = React.createElement(i18n.VaultLocaleProvider, null, node);
  await act(async () => { root.render(node); });
  await tick(5, 500);
  const t = { root, el, confirm: state.onConfirm! };
  t.confirm = state.onConfirm!; tabs.push(t); return t;
}
async function close(t: Tab) { await act(async () => t.root.unmount()); t.el.remove(); tabs = tabs.filter((x) => x !== t); }
const click = async (t: Tab, id: string) => {
  const b = t.el.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
  expect(b, id).not.toBeNull();
  await act(async () => { b!.click(); });
};
const has = (t: Tab, id: string) => !!t.el.querySelector(`[data-testid="${id}"]`);
const copyButtons = (t: Tab) => t.el.querySelectorAll('[data-testid^="legacy-claim-copy-"]').length;
const okReceipt = (mine: () => void) => async () => { mine(); return { success: true, receipt: { transactionHash: HASH } }; };
const mineRegister = () => { state.registrationTime++; state.chain = { active: true, cid: state.lastCid }; };
beforeAll(async () => { await import("@/app/vault/screens/LegacySwitchPanel"); await import("@/app/vault/i18n"); await import("@vaultkeepr/legacy"); await import("@/lib/legacyArmClient"); await import("@/app/api/legacy/status/route"); }, 240000);
beforeEach(() => {
  vi.useFakeTimers();
  state.sessionRevision++;
  state.useKernel = false;
  state.blockNumber = BigInt(20);
  state.registrationTime = BigInt(50);
  state.readBlock = null;
  store.clear(); state.toasts = []; state.lastCid = ""; state.uploadStatus = 200;
  state.chain = { active: false, cid: "" };
  state.send = async () => "0x" + "01".repeat(32);
  state.receipt = okReceipt(mineRegister);
  statusLog = [];
  storage.setItem(BEN, encode([{ id: "b1", label: "Alice", email: "a@b.co" }]));
  vi.stubGlobal("fetch", async (url: any, init: any) => {
    const u = String(url);
    if (u.includes("/api/legacy/status")) {
      const { GET } = await import("@/app/api/legacy/status/route");
      const res: any = await GET({ url: "http://localhost" + u, headers: new Headers() } as any);
      const body = await res.json(); statusLog.push(JSON.stringify(body));
      return { ok: res.status === 200, status: res.status, json: async () => body };
    }
    if (u.includes("/api/legacy/envelope")) {
      if (state.uploadStatus !== 200) return { ok: false, status: state.uploadStatus, json: async () => ({ error: "legacyErrorEnvelopeUpload" }) };
      const { envelopeCidFor } = await import("@vaultkeepr/legacy");
      state.lastCid = await (envelopeCidFor as any)(JSON.parse(init.body).bundle);
      return { ok: true, status: 200, json: async () => ({ cid: state.lastCid }) };
    }
    throw new Error("unexpected fetch " + u);
  });
});
afterEach(async () => { for (const t of [...tabs]) await close(t); vi.useRealTimers(); });

const copied: string[] = [];
Object.defineProperty(navigator, "clipboard", { value: { writeText: async (v: string) => { copied.push(v); } }, configurable: true });
async function shown(t: Tab): Promise<string[]> {
  copied.length = 0;
  const bs = [...t.el.querySelectorAll('[data-testid^="legacy-claim-copy-"]')] as HTMLButtonElement[];
  for (const b of bs) await act(async () => { b.click(); });
  return [...copied];
}
const url = (n: number) => "https://app.test/legacy/claim#probe" + n;
const badge = (t: Tab) => (t.el.textContent?.includes("Active") ? "Active" : t.el.textContent?.includes("Inactive") ? "Inactive" : "?");
const c: any = state;
async function armA(): Promise<{ n: number; cid: string }> {
  const t = await open();
  state.receipt = okReceipt(mineRegister);
  await click(t, "legacy-activate"); await settle();
  expect(await shown(t)).toEqual([url(state.n)]);
  const r = { n: state.n, cid: state.lastCid };
  await close(t); return r;
}
const O2 = "0x3333333333333333333333333333333333333333";
const revert = async () => ({ success: false, receipt: { transactionHash: HASH } });
const ben = () => (decodeKey(BEN) ?? []).length;
async function reloads(id: string, cid: string, n: number, extra: any = {}) {
  state.chain = { active: true, cid };
  const seen: string[][] = []; let t!: Tab;
  for (let i = 0; i < 3; i++) { t = await open(); await settle(); seen.push(await shown(t)); if (i < 2) await close(t); }
  expect(seen[2], "heir link shown for the envelope that is really active on chain").toEqual([url(n)]);
}

describe("LegacySwitchPanel operations that outlive the panel and recoverable checkpoint", () => {
  it("keeps the registration visible when the user stays on Settings during a migration re-arm", async () => {
    state.chain = { active: true, cid: "pending:legacy-placeholder" };
    const t = await open(); await settle();
    let sends = 0, receipts = 0;
    state.send = async () => { sends++; return "0x" + "01".repeat(32); };
    state.receipt = async () => { receipts++; if (receipts === 1) state.chain = { active: false, cid: "" }; else mineRegister(); return { success: true, receipt: { transactionHash: HASH } }; };
    await click(t, "legacy-migration-rearm"); await settle();
    expect(sends).toBe(2);
    expect(state.chain).toEqual({ active: true, cid: state.lastCid });
  });

  it("migration re-arm: leaving Settings while the revoke mines still registers the new envelope", async () => {
    state.chain = { active: true, cid: "pending:legacy-placeholder" };
    const t = await open(); await settle();
    let sends = 0, receipts = 0; let release!: () => void;
    state.send = async () => { sends++; return "0x" + "01".repeat(32); };
    state.receipt = () => {
      receipts++;
      if (receipts === 1) return new Promise((r) => { release = () => { state.chain = { active: false, cid: "" }; r({ success: true, receipt: { transactionHash: HASH } }); }; });
      mineRegister(); return Promise.resolve({ success: true, receipt: { transactionHash: HASH } });
    };
    await click(t, "legacy-migration-rearm"); await tick(4, 500);
    expect(sends).toBe(1);
    await close(t);
    release();
    await settle();
    expect(sends, "the register follows the mined revoke").toBe(2);
    expect(state.chain.active).toBe(true);
    expect(state.toasts).toEqual([]);
    const u = await open(); await settle();
    expect(await shown(u)).toEqual([url(state.n)]);
    expect(has(u, "legacy-revoke"), "armed controls on return").toBe(true);
  });

  it("plain Activate: leaving Settings during the envelope upload still registers", async () => {
    const t = await open();
    let sends = 0; let release!: () => void;
    state.send = async () => { sends++; return "0x" + "01".repeat(32); };
    (state as any).beforeReady = () => new Promise<void>((r) => { release = r; });
    await click(t, "legacy-activate"); await tick(4, 500);
    expect(sends).toBe(0);
    await close(t);
    release(); (state as any).beforeReady = null;
    await settle();
    expect(sends).toBe(1);
    expect(state.chain.active).toBe(true);
    expect(state.toasts).toEqual([]);
    const u = await open(); await settle();
    expect(await shown(u)).toEqual([url(state.n)]);
  });

  it("an account switch during the upload stops the started registration", async () => {
    const t = await open();
    let sends = 0; let release!: () => void;
    state.send = async () => { sends++; return "0x" + "01".repeat(32); };
    (state as any).beforeReady = () => new Promise<void>((r) => { release = r; });
    await click(t, "legacy-activate"); await tick(4, 500);
    const old = state.vault;
    try {
      state.sessionRevision++;
      (state as any).vault = { ...old, walletAddress: O2, getSyncIdentityAccount: () => ({ address: O2, signMessage: async () => "0x" + "5".repeat(130) }) };
      const { LegacySwitchPanel } = await import("@/app/vault/screens/LegacySwitchPanel");
      const i18n: any = await import("@/app/vault/i18n");
      let node: any = React.createElement(LegacySwitchPanel, { premium: { isPremium: true } });
      if (i18n.VaultLocaleProvider) node = React.createElement(i18n.VaultLocaleProvider, null, node);
      await act(async () => { t.root.render(node); });
      release();
      await settle();
      expect(sends).toBe(0);
      expect(state.toasts).toEqual([]);
      expect((decodeKey(PENDING) ?? {})[O2]).toBeUndefined();
    } finally { (state as any).vault = old; (state as any).beforeReady = null; }
  });

  it("a failure after the panel closed is still reported to the user", async () => {
    const t = await open();
    let sends = 0; let release!: () => void;
    state.send = async () => { sends++; throw new Error("AA: simulation reverted"); };
    (state as any).beforeReady = () => new Promise<void>((r) => { release = r; });
    await click(t, "legacy-activate"); await tick(4, 500);
    await close(t);
    release(); (state as any).beforeReady = null;
    await settle();
    expect(sends).toBe(1);
    expect(state.toasts.length).toBeGreaterThan(0);
  });

  it("reorg: B observed at the unsafe head then dropped, A active again: A's link comes back", async () => {
    const a = await armA();
    const regA = state.registrationTime;
    state.registrationTime = regA + BigInt(10);
    state.chain = { active: true, cid: "sha256-" + "b".repeat(64) };
    let t = await open(); await settle(); await close(t);
    expect(await shown(t)).toEqual([]);
    state.registrationTime = regA;
    await reloads("W3-reorg", a.cid, a.n);
  });

  it("reorg past the checkpoint height: A active again at higher blocks than B: A's link comes back", async () => {
    const a = await armA();
    const regA = state.registrationTime;
    state.registrationTime = regA + BigInt(10);
    state.chain = { active: true, cid: "sha256-" + "b".repeat(64) };
    let t = await open(); await tick(3, 500); await close(t);
    state.registrationTime = regA;
    await reloads("reorg-forward-height", a.cid, a.n);
  });

  it("one absurd block number (10^15) then honest reads: a later real registration is shown", async () => {
    await armA();
    state.readBlock = BigInt(10) ** BigInt(15);
    let t = await open(); await settle(); await close(t);
    state.readBlock = null;
    const C = "sha256-" + "7".repeat(64);
    const p = decodeKey(PENDING) ?? {};
    p[OWNER] = { ...(p[OWNER] ?? {}), [C]: { envelopeCid: C, attemptId: "x", claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: "s", claimUrl: "urlC", designatedBy: "email" }] } };
    storage.setItem(PENDING, encode(p));
    state.registrationTime += BigInt(5);
    state.chain = { active: true, cid: C };
    t = await open(); await settle();
    expect(await shown(t)).toEqual(["urlC"]);
  });

  it("a node stuck behind the checkpoint never confirms the older registration; the truth shows once it moves", async () => {
    const a = await armA();
    const B = "sha256-" + "2".repeat(64);
    const rec = { envelopeCid: a.cid, claims: [{ label: "Alice", address: "0x" + "22".repeat(20), secret: "s", claimUrl: "urlA", designatedBy: "email" }] };
    storage.setItem(CLAIMS, encode({ [OWNER]: { ...rec, envelopeCid: B, claims: [{ ...rec.claims[0], claimUrl: "urlB" }] } }));
    storage.setItem(PENDING, encode({ [OWNER]: { [a.cid]: rec } }));
    storage.setItem("vk-legacy-observation:" + OWNER, encode({ blockNumber: 40, registeredAt: 60, active: true, envelopeCid: B }));
    state.readBlock = BigInt(39);
    state.chain = { active: true, cid: a.cid };
    const t = await open(); await settle();
    expect(await shown(t)).toEqual([]);
    expect(decodeKey("vk-legacy-observation:" + OWNER).envelopeCid).toBe(B);
    await close(t);
    state.chain = { active: true, cid: B };
    state.registrationTime = BigInt(60);
    state.readBlock = null;
    state.blockNumber = BigInt(40);
    const back = await open(); await settle();
    expect(await shown(back)).toEqual(["urlB"]);
  });

  it("ignores a saved checkpoint beyond the plausible height range", async () => {
    const a = await armA();
    storage.setItem("vk-legacy-observation:" + OWNER, encode({ blockNumber: 5_000_000_000, registeredAt: 90, active: false, envelopeCid: "" }));
    state.chain = { active: true, cid: a.cid };
    const t = await open(); await settle();
    expect(await shown(t)).toEqual([url(a.n)]);
    expect(decodeKey("vk-legacy-observation:" + OWNER).blockNumber).toBeLessThan(1000);
  });

  it("two reads that disagree never confirm a backward observation", async () => {
    const a = await armA();
    storage.setItem("vk-legacy-observation:" + OWNER, encode({ blockNumber: 40, registeredAt: 60, active: true, envelopeCid: "sha256-" + "2".repeat(64) }));
    const C = "sha256-" + "3".repeat(64);
    let flip = false;
    state.blockNumber = BigInt(30);
    state.chain = { active: true, cid: a.cid };
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (u: any, i: any) => {
      flip = !flip;
      if (String(u).includes("/api/legacy/status") && flip) {
        return { ok: true, status: 200, json: async () => ({ active: true, configured: true, envelopeCid: C, blockNumber: Number(state.blockNumber++), registeredAt: 61 }) };
      }
      return (real as any)(u, i);
    });
    const t = await open(); await settle();
    expect(await shown(t)).toEqual([]);
    expect(decodeKey("vk-legacy-observation:" + OWNER).blockNumber).toBe(40);
  });

  it("keeps the newer checkpoint when a canonical node catches up through older blocks", async () => {
    const a = await armA();
    const registeredA = state.registrationTime;
    const latestCid = "sha256-" + "b".repeat(64);
    state.chain = { active: true, cid: latestCid };
    state.registrationTime += BigInt(10);
    state.blockNumber = BigInt(1000);
    await close(await open());

    state.chain = { active: true, cid: a.cid };
    state.registrationTime = registeredA;
    state.blockNumber = BigInt(600);
    const lagging = await open();
    await settle();
    expect(await shown(lagging)).toEqual([]);
    expect(decodeKey("vk-legacy-observation:" + OWNER).envelopeCid).toBe(latestCid);
    expect(has(lagging, "legacy-revoke")).toBe(true);
  });

  async function beginUploadAndLeave() {
    const tab = await open();
    let release!: () => void;
    c.beforeReady = () => new Promise<void>((resolve) => { release = resolve; });
    const send = vi.fn(async () => "0x" + "01".repeat(32));
    state.send = send;
    await click(tab, "legacy-activate");
    await tick(4, 500);
    expect(release).toBeTypeOf("function");
    await close(tab);
    c.beforeReady = null;
    return { send, release: async () => { release(); await settle(); } };
  }

  it.each(["lock and unlock", "switch to B and back to A"])("discards the pending activation after %s", async (transition) => {
    const operation = await beginUploadAndLeave();
    const initialAccount = state.vault.getSyncIdentityAccount;
    const currentRevision = state.sessionRevision;
    try {
      c.vault.getSyncIdentityAccount = transition === "lock and unlock" ? () => null : () => ({ address: O2 });
      state.sessionRevision++;
      c.vault.getSyncIdentityAccount = initialAccount;
      state.sessionRevision++;
      expect(state.sessionRevision).toBe(currentRevision + 2);
      await operation.release();
      expect(operation.send).not.toHaveBeenCalled();
      expect(state.chain.active).toBe(false);
      expect(state.toasts).toEqual([]);
    } finally {
      c.vault.getSyncIdentityAccount = initialAccount;
    }
  });

  it("guards the final signature when the session changes during fee preparation", async () => {
    state.useKernel = true;
    let release!: () => void;
    const sentToBundler = vi.fn();
    state.send = async (params) => {
      await new Promise<void>((resolve) => { release = resolve; });
      await params!.account!.signUserOperation();
      sentToBundler();
      return "0x" + "01".repeat(32);
    };
    const tab = await open();
    await click(tab, "legacy-activate");
    await tick(4, 500);
    expect(release).toBeTypeOf("function");
    await close(tab);
    state.sessionRevision += 2;
    await act(async () => release());
    await settle();
    expect(sentToBundler).not.toHaveBeenCalled();
    expect(state.chain.active).toBe(false);
  });

  it("honors a newer confirmed revocation while an earlier activation prepares its envelope", async () => {
    const operation = await beginUploadAndLeave();
    state.chain = { active: true, cid: "sha256-" + "b".repeat(64) };
    state.registrationTime++;
    const tab = await open();
    const revoke = vi.fn(async () => {
      state.chain = { active: false, cid: "" };
      return { success: true, receipt: { transactionHash: HASH } };
    });
    state.receipt = revoke;
    await click(tab, "legacy-revoke");
    await act(async () => state.onConfirm!());
    await settle();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(state.chain.active).toBe(false);
    await operation.release();
    expect(operation.send).toHaveBeenCalledTimes(1);
    expect(state.chain.active).toBe(false);
    expect(await shown(tab)).toEqual([]);
  });

  it("cancels a pending activation when a beneficiary is removed after returning to Settings", async () => {
    const operation = await beginUploadAndLeave();
    const tab = await open();
    expect((tab.el.querySelector('[data-testid="legacy-activate"]') as HTMLButtonElement).disabled).toBe(true);
    await click(tab, "legacy-beneficiary-remove-b1");
    expect(ben()).toBe(0);
    await operation.release();
    expect(operation.send).not.toHaveBeenCalled();
    expect(state.chain.active).toBe(false);
  });

  it("keeps a second re-arm from dispatching while the first revocation is pending", async () => {
    state.chain = { active: true, cid: "pending:legacy-placeholder" };
    let release!: () => void;
    const send = vi.fn(async () => "0x" + "01".repeat(32));
    state.send = send;
    state.receipt = vi.fn(okReceipt(mineRegister)).mockImplementationOnce(() => new Promise((resolve) => {
      release = () => {
        state.chain = { active: false, cid: "" };
        resolve({ success: true, receipt: { transactionHash: HASH } });
      };
    }));
    const first = await open();
    await click(first, "legacy-migration-rearm");
    await close(first);
    const returned = await open();
    const second = returned.el.querySelector('[data-testid="legacy-migration-rearm"]') as HTMLButtonElement;
    expect(second.disabled).toBe(true);
    await act(async () => second.click());
    expect(send).toHaveBeenCalledTimes(1);
    expect(await shown(returned)).toEqual([]);
    await act(async () => release());
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(state.chain).toEqual({ active: true, cid: state.lastCid });
    expect(await shown(returned)).toEqual([url(state.n)]);
  });

  it("an absurd block number is never stored as the checkpoint", async () => {
    const a = await armA();
    state.readBlock = BigInt(10) ** BigInt(15);
    const before = store.get("vk-legacy-observation:" + OWNER);
    const t = await open(); await tick(2, 500);
    expect(store.get("vk-legacy-observation:" + OWNER)).toBe(before);
    state.readBlock = null;
    await settle();
    expect(decodeKey("vk-legacy-observation:" + OWNER).blockNumber).toBeLessThan(1000);
    await close(t);
    expect(state.chain.cid).toBe(a.cid);
  });
});
vi.mock("@/lib/vault-web/storeIndexedDb", async (orig) => ({
  ...(await orig<any>()),
  createIndexedDbVaultStore: () => ({ clear: async () => {}, get: async () => null }),
}));
// the real route rate-limits 30 req/min per IP in-process; neutralised so tests do not starve each other
vi.mock("@/lib/rateLimit", async (orig) => ({ ...(await orig<any>()), checkRateLimit: () => ({ allowed: true, retryAfterMs: 0 }) }));
