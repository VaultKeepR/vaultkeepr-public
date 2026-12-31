import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => {
  const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
  return {
    useVault: vi.fn(),
    usePremium: vi.fn(),
    useLocale: vi.fn(),
    toast,
    sendMessage: vi.fn(),
    getCachedPassword: vi.fn(),
    fetch: vi.fn()
  };
});

vi.mock("../context/VaultContext", () => ({
  useVault: () => mocks.useVault()
}));
vi.mock("../context/LocaleContext", () => ({
  useLocale: () => mocks.useLocale()
}));
vi.mock("../hooks/usePremium", () => ({
  usePremium: () => mocks.usePremium()
}));
vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("framer-motion", async () => {
  const React = await import("react");
  return {
    motion: {
      div: ({ children, ...props }: any) => React.createElement("div", props, children)
    }
  };
});
vi.mock("./SettingsUI", () => ({
  SettingsCard: ({ children }: any) => <div>{children}</div>,
  SectionTitle: ({ children }: any) => <div>{children}</div>
}));
vi.mock("./ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("../lib/getCachedPassword", () => ({
  getCachedPassword: mocks.getCachedPassword
}));
vi.mock("@vaultkeepr/legacy", () => ({
  syncBeneficiariesToIpfs: vi.fn(),
  fetchBeneficiariesFromIpfs: vi.fn().mockResolvedValue(null)
}));
vi.mock("@vaultkeepr/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() }
}));

import { LegacyPanel } from "./LegacyPanel";

const EOA = "0x" + "11".repeat(20);
const SA = "0x" + "22".repeat(20);
const PROOF_TS = 1_700_000_000_000;
const INVITE_URL = "https://app.vaultkeepr.xyz/api/legacy/invite";

type MockResponse = { status: number; body?: unknown };

function installChrome() {
  const chromeMock = {
    runtime: {
      sendMessage: (msg: { type: string; action?: string; address?: string }, cb?: (res: unknown) => void) => {
        mocks.sendMessage(msg);
        let response: unknown = { ok: true };
        if (msg.type === "GET_SA_ADDRESS") {
          response = { address: SA };
        } else if (msg.type === "OWNER_PROOF") {
          response = {
            ok: true,
            signature: `0xsig-${msg.action}`,
            message: `VaultKeepR:${msg.address}:${msg.action}:${PROOF_TS}`
          };
        } else if (msg.type === "LEGACY_REGISTER") {
          response = {
            ok: true,
            txHash: "0x" + "a".repeat(64),
            envelopeCid: "sha256-" + "b".repeat(64)
          };
        } else if (msg.type === "LEGACY_GET_CLAIMS") {
          response = {
            ok: true,
            claims: {
              envelopeCid: "sha256-" + "b".repeat(64),
              claims: [{
                label: "Alice",
                email: "alice@example.com",
                address: "0x" + "33".repeat(20),
                secret: "cd".repeat(32),
                claimUrl: "https://vaultkeepr.xyz/legacy/claim#demo",
                designatedBy: "address"
              }]
            }
          };
        }
        if (typeof cb === "function") {
          cb(response);
          return;
        }
        return Promise.resolve(response);
      }
    },
    storage: {
      local: {
        get: vi.fn(async (_key: string | string[], cb?: (r: Record<string, unknown>) => void) => {
          const value = {};
          if (typeof cb === "function") cb(value);
          return value;
        }),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {})
      }
    }
  };
  (globalThis as unknown as { chrome: unknown }).chrome = chromeMock;
}

function installFetch(inviteResponse: MockResponse, opts: { rejectInvite?: boolean } = {}) {
  mocks.fetch.mockImplementation(async (url: string) => {
    if (String(url).includes("/api/legacy/status")) {
      return { ok: true, status: 200, json: async () => ({ active: false }) };
    }
    if (String(url).includes("/api/legacy/invite")) {
      if (opts.rejectInvite) throw new TypeError("Failed to fetch");
      return {
        ok: inviteResponse.status >= 200 && inviteResponse.status < 300,
        status: inviteResponse.status,
        json: async () => inviteResponse.body ?? {}
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });
}

function inviteCalls(): { url: string; init?: { body?: string; headers?: Record<string, string> } }[] {
  return mocks.fetch.mock.calls
    .filter(([url]) => String(url).includes("/api/legacy/invite"))
    .map(([url, init]) => ({ url: String(url), init }));
}

async function submitEmailBeneficiary() {
  render(<LegacyPanel onClose={() => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "legacy.setup" }));
  fireEvent.change(screen.getByPlaceholderText("legacy.beneficiaryLabel *"), {
    target: { value: "Alice" }
  });
  fireEvent.change(screen.getByPlaceholderText("legacy.contactEmail"), {
    target: { value: "alice@example.com" }
  });
  fireEvent.click(screen.getByRole("button", { name: /legacy.addBeneficiary/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
  installChrome();
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.useVault.mockReturnValue({ address: EOA });
  mocks.usePremium.mockReturnValue({ isPremium: true });
  mocks.useLocale.mockReturnValue({ t: (key: string) => key, locale: "en" });
  mocks.getCachedPassword.mockResolvedValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as unknown as { VAULT_APP_URL?: string }).VAULT_APP_URL;
  delete (window as unknown as { VAULT_SITE_URL?: string }).VAULT_SITE_URL;
});

describe("LegacyPanel legacy invite", () => {
  it("sends the dated owner proof for legacy-invite with walletAddress and the smart-account ownerAddress", async () => {
    installFetch({ status: 200, body: { inviteLink: "https://app.vaultkeepr.xyz/legacy/invite#x", emailSent: true } });

    await submitEmailBeneficiary();

    await waitFor(() => expect(inviteCalls()).toHaveLength(1));
    expect(mocks.sendMessage).toHaveBeenCalledWith({
      type: "OWNER_PROOF",
      action: "legacy-invite",
      address: EOA
    });

    const call = inviteCalls()[0];
    expect(call.url).toBe(INVITE_URL);
    expect(call.init?.headers).toEqual({ "Content-Type": "application/json" });
    const body = JSON.parse(call.init?.body ?? "{}");
    expect(body.ownerAddress).toBe(SA);
    expect(body.walletAddress).toBe(EOA);
    expect(body.signature).toBe("0xsig-legacy-invite");
    expect(body.message).toBe(`VaultKeepR:${EOA}:legacy-invite:${PROOF_TS}`);
    expect(body.beneficiary).toEqual({ email: "alice@example.com", label: "Alice" });
    expect(body.locale).toBe(document.documentElement.lang || "fr");
    expect(mocks.toast.success).toHaveBeenCalledWith("legacy.inviteSent");
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("shows no success toast and an explicit premium error when the server requires an active paid plan", async () => {
    installFetch({ status: 403, body: { error: "Premium requis pour l'héritage numérique." } });

    await submitEmailBeneficiary();

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("legacy.inviteErrorPremium"));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it.each([
    ["missing proof", { status: 403, body: { error: "preuve requise" } }],
    ["refused, invalid or expired proof", { status: 403, body: { error: "preuve invalide" } }]
  ])("shows no success toast and an explicit proof error for %s", async (_label, response) => {
    installFetch(response);

    await submitEmailBeneficiary();

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("legacy.inviteErrorProof"));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it.each([
    ["payment required status", { status: 402, body: { error: "Payment Required" } }],
    ["other forbidden error", { status: 403, body: { error: "Forbidden" } }],
    ["server validation error", { status: 400, body: { error: "Invalid signer address" } }],
    ["rate limit", { status: 429, body: { error: "Too many requests. Please try again later." } }],
    ["server error", { status: 500, body: { error: "Internal error" } }],
    ["unreadable error body", { status: 502, body: undefined }]
  ])("shows no success toast and a generic clear error for %s", async (_label, response) => {
    installFetch(response);

    await submitEmailBeneficiary();

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("legacy.inviteErrorGeneric"));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("shows no success toast and a generic clear error when the network request fails", async () => {
    installFetch({ status: 500 }, { rejectInvite: true });

    await submitEmailBeneficiary();

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("legacy.inviteErrorGeneric"));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });
});

describe("LegacyPanel invitation link origin", () => {
  it("copies invitation links on the public site, never on the API-only VAULT_APP_URL host", async () => {
    (window as unknown as { VAULT_APP_URL?: string }).VAULT_APP_URL = "https://app.vaultkeepr.xyz";
    delete (window as unknown as { VAULT_SITE_URL?: string }).VAULT_SITE_URL;
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    installFetch({ status: 200, body: { active: false } });

    render(<LegacyPanel onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "legacy.setup" }));
    fireEvent.click(screen.getByTitle("legacy.inviteLink"));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const link = writeText.mock.calls[0][0] as string;
    expect(link.startsWith("https://vaultkeepr.xyz/legacy/invite#base64(")).toBe(true);
    expect(link).not.toContain("app.vaultkeepr.xyz");
  });

  it("honours the configured public site origin", async () => {
    (window as unknown as { VAULT_SITE_URL?: string }).VAULT_SITE_URL = "https://staging.example/";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    installFetch({ status: 200, body: { active: false } });

    render(<LegacyPanel onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "legacy.setup" }));
    fireEvent.click(screen.getByTitle("legacy.inviteLink"));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const link = writeText.mock.calls[0][0] as string;
    expect(link.startsWith("https://staging.example/legacy/invite#base64(")).toBe(true);
  });
});

describe("LegacyPanel on-device arming", () => {
  it("arms the legacy through the background and displays the received claim links", async () => {
    installFetch({ status: 200, body: { active: false } });
    render(<LegacyPanel onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "legacy.setup" }));
    fireEvent.change(screen.getByPlaceholderText("legacy.beneficiaryLabel *"), {
      target: { value: "Alice" }
    });
    fireEvent.change(screen.getByPlaceholderText("legacy.contactAddress"), {
      target: { value: "0x" + "33".repeat(20) }
    });
    fireEvent.click(screen.getByRole("button", { name: /legacy.addBeneficiary/ }));

    fireEvent.click(await screen.findByRole("button", { name: "legacy.activate" }));

    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("legacy.activateSuccess"));
    const registerCall = mocks.sendMessage.mock.calls.find(([msg]) => msg.type === "LEGACY_REGISTER");
    expect(registerCall?.[0]).toEqual({
      type: "LEGACY_REGISTER",
      delayDays: 90,
      graceDays: 7,
      rearm: false,
      beneficiaries: [{ label: "Alice", email: undefined, address: "0x" + "33".repeat(20) }]
    });
    expect(await screen.findByText("legacy.claimsTitle")).toBeDefined();
    expect(screen.getByText("alice@example.com")).toBeDefined();
  });
});
