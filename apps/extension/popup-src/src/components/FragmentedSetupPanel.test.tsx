import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  fetch: vi.fn(),
  saveDeviceFragment: vi.fn(),
  copyWithAutoClear: vi.fn(),
  createFragmentedVault: vi.fn(),
  encryptFragmentsForStorage: vi.fn()
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => ({ locale: "en", t: (key: string) => key })
}));
vi.mock("../lib/chromeMessaging", () => ({ sendMessage: mocks.sendMessage }));
vi.mock("../lib/fragmentStorage", () => ({ saveDeviceFragment: mocks.saveDeviceFragment }));
vi.mock("../lib/secureClipboard", () => ({ copyWithAutoClear: mocks.copyWithAutoClear }));
vi.mock("qrcode", () => ({ default: { toCanvas: vi.fn().mockResolvedValue(undefined) } }));
vi.mock("@vaultkeepr/i18n", () => ({ getTranslations: () => ({ fragmented: {} }) }));
vi.mock("@vaultkeepr/recovery", () => ({
  createFragmentedVault: mocks.createFragmentedVault,
  generateRecoveryId: () => "a".repeat(32),
  encryptFragmentsForStorage: mocks.encryptFragmentsForStorage,
  DEFAULT_FRAGMENTED_CONFIG: {
    threshold: 3,
    total: 5,
    distribution: { device: 0, ipfs: 1, contact: 2, smartcontract: 3, api: 4 }
  },
  isContractConfigured: (config: { contractAddress?: string }) =>
    Boolean(config?.contractAddress && config.contractAddress.length === 42)
}));

import { FragmentedSetupPanel } from "./FragmentedSetupPanel";

const OWNER = "0x1234567890abcdef1234567890abcdef12345678";
const AA = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";
const RECOVERY_ID = "b".repeat(32);

function setupFetch(response: { ok: boolean; status: number; body: unknown }, contractAddress = "") {
  mocks.fetch.mockImplementation(async (url: string) => {
    if (String(url).includes("config.json")) {
      return { ok: true, status: 200, json: async () => ({ fragmentContractAddress: contractAddress }) };
    }
    if (String(url).includes("/api/fragmented/setup")) {
      return {
        ok: response.ok,
        status: response.status,
        json: async () => response.body
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });
}

function setupCalls() {
  return mocks.fetch.mock.calls.filter(([url]) => String(url).includes("/api/fragmented/setup"));
}

async function startSetup() {
  render(<FragmentedSetupPanel entries={[]} onClose={() => {}} />);
  fireEvent.change(screen.getByPlaceholderText("fragmented.placeholderGenerateOrPaste"), {
    target: { value: RECOVERY_ID }
  });
  fireEvent.click(screen.getByRole("button", { name: "fragmented.activate3of5" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  (globalThis as unknown as { chrome: unknown }).chrome = {
    runtime: { getURL: (path: string) => `chrome-extension://test/${path}` }
  };
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.sendMessage.mockResolvedValue({
    ok: true,
    walletAddress: AA,
    ownerAddress: OWNER,
    signature: "0xsig-fragmented"
  });
  mocks.createFragmentedVault.mockResolvedValue({
    encryptedVault: { ciphertext: "cipher", nonce: "nonce", commitment: "commitment" },
    fragments: [0, 1, 2, 3, 4].map((i) => new Uint8Array([i])),
    lookupIdHash: "f".repeat(64),
    config: {
      threshold: 3,
      total: 5,
      distribution: { device: 0, ipfs: 1, contact: 2, smartcontract: 3, api: 4 }
    }
  });
  mocks.encryptFragmentsForStorage.mockReturnValue([0, 1, 2, 3, 4].map((i) => ({ fragmentIndex: i })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FragmentedSetupPanel authenticated setup", () => {
  it("requests the background signature and sends walletAddress, ownerAddress and signature", async () => {
    setupFetch({ ok: true, status: 200, body: { manifest: { lookupIdHash: "f".repeat(64) } } });

    await startSetup();

    await waitFor(() => expect(setupCalls()).toHaveLength(1));
    expect(mocks.sendMessage).toHaveBeenCalledWith({ type: "FRAGMENTED_SETUP_AUTH" });
    const body = JSON.parse(setupCalls()[0][1]?.body ?? "{}");
    expect(body.walletAddress).toBe(AA.toLowerCase());
    expect(body.ownerAddress).toBe(OWNER);
    expect(body.signature).toBe("0xsig-fragmented");
    expect(body.lookupIdHash).toBe("f".repeat(64));
    expect(await screen.findByText("fragmented.partsUploaded")).toBeTruthy();
    expect(mocks.saveDeviceFragment).toHaveBeenCalledTimes(1);
    expect(mocks.saveDeviceFragment.mock.calls[0]?.[2]).toBe("f".repeat(64));
  });

  it("does not call setup when no account signature is available", async () => {
    mocks.sendMessage.mockResolvedValue({ ok: false, error: "locked" });

    await startSetup();

    expect(await screen.findByText("fragmented.errorSetupAuth")).toBeTruthy();
    expect(setupCalls()).toHaveLength(0);
    expect(screen.queryByText("fragmented.partsUploaded")).toBeNull();
  });

  it("shows a clear Premium error on 403 and does not show success or save a device part", async () => {
    setupFetch({ ok: false, status: 403, body: { error: "Premium requis pour le Shamir." } });

    await startSetup();

    expect(await screen.findByText("fragmented.errorPremiumRequired")).toBeTruthy();
    expect(screen.queryByText("fragmented.partsUploaded")).toBeNull();
    expect(mocks.saveDeviceFragment).not.toHaveBeenCalled();
  });
});

describe("FragmentedSetupPanel on-chain storage through the background", () => {
  const CONTRACT = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";
  const AUTH_REPLY = {
    ok: true,
    walletAddress: AA,
    ownerAddress: OWNER,
    signature: "0xsig-fragmented"
  };
  const STORE_MESSAGE = {
    type: "FRAGMENTED_STORE_ONCHAIN",
    lookupIdHash: "f".repeat(64),
    smartcontractPayload: JSON.stringify({ fragmentIndex: 2 })
  };

  function mockSendForOnChain(storeReply: unknown | Promise<unknown>) {
    mocks.sendMessage.mockImplementation(async (message: { type?: string }) => {
      if (message?.type === "FRAGMENTED_SETUP_AUTH") return AUTH_REPLY;
      if (message?.type === "FRAGMENTED_STORE_ONCHAIN") return storeReply;
      throw new Error(`Unexpected message: ${message?.type}`);
    });
  }

  async function reachOnChainStep() {
    setupFetch(
      { ok: true, status: 200, body: { manifest: { lookupIdHash: "f".repeat(64) } } },
      CONTRACT
    );
    await startSetup();
    expect(await screen.findByText("fragmented.partsUploaded")).toBeTruthy();
    return screen.findByRole("button", { name: "fragmented.storeOnChain" });
  }

  it("asks the background with only the lookup hash and payload and waits before showing success", async () => {
    let resolveStore!: (value: unknown) => void;
    const pending = new Promise((resolve) => {
      resolveStore = resolve;
    });
    mockSendForOnChain(pending);

    const button = await reachOnChainStep();
    fireEvent.click(button);

    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledWith(STORE_MESSAGE));
    expect(mocks.sendMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "FRAGMENTED_STORE_ONCHAIN", contractAddress: expect.anything() })
    );
    expect(screen.queryByText("fragmented.storeOnChainDone")).toBeNull();
    expect(screen.queryByText("fragmented.onChainDeprecated")).toBeNull();

    await act(async () => {
      resolveStore({ ok: true, txHash: "0xtx" });
      await pending;
    });

    expect(await screen.findByText("fragmented.storeOnChainDone")).toBeTruthy();
    expect(screen.getByText("fragmented.viewTransaction")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "fragmented.storeOnChain" })).toBeNull();
  });

  it("shows the Premium error returned by the background and does not show success", async () => {
    mockSendForOnChain({ ok: false, error: "premium-required" });

    const button = await reachOnChainStep();
    fireEvent.click(button);

    expect(await screen.findByText("fragmented.errorPremiumRequired")).toBeTruthy();
    expect(screen.queryByText("fragmented.storeOnChainDone")).toBeNull();
    expect(screen.getByRole("button", { name: "fragmented.storeOnChain" })).toBeTruthy();
  });

  it("shows the ownership verification failure and never success", async () => {
    mockSendForOnChain({ ok: false, error: "verify-failed" });

    const button = await reachOnChainStep();
    fireEvent.click(button);

    expect(await screen.findByText("fragmented.storeVerifyFailed")).toBeTruthy();
    expect(screen.queryByText("fragmented.storeOnChainDone")).toBeNull();
  });

  it("maps relay failures to the generic on-chain error", async () => {
    mockSendForOnChain({ ok: false, error: "relay-failed" });

    const button = await reachOnChainStep();
    fireEvent.click(button);

    expect(await screen.findByText("fragmented.storeRelayFailed")).toBeTruthy();
    expect(screen.queryByText("fragmented.storeOnChainDone")).toBeNull();
  });
});
