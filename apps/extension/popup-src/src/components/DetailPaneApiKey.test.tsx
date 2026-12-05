import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DetailPane } from "./DetailPane";

const useVaultMock = vi.fn();
const usePremiumMock = vi.fn();
const useLocaleMock = vi.fn();
const useDemoModeMock = vi.fn();

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: vi.fn().mockResolvedValue({ ok: true }),
  sendMessageToTab: vi.fn().mockResolvedValue({})
}));

vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));

vi.mock("../hooks/usePremium", () => ({
  usePremium: () => usePremiumMock()
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => useLocaleMock()
}));

vi.mock("../context/DemoContext", () => ({
  useDemoMode: () => useDemoModeMock()
}));

vi.mock("framer-motion", () => {
  const React = require("react");
  return {
    motion: {
      div: ({ children, ...props }: any) => React.createElement("div", props, children)
    },
    AnimatePresence: ({ children }: any) => React.createElement(React.Fragment, {}, children),
    useReducedMotion: () => false
  };
});

const apiEntry = {
  id: "api-1",
  folder: "api",
  title: "OpenRouter",
  url: "https://openrouter.ai/api/v1",
  username: "",
  password: "sk-or-v1-secret",
  notes: "usage perso",
  passwordMaxAgeDays: 90,
  passwordChangedAt: Date.now()
};

describe("DetailPane — API key detail view", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLocaleMock.mockReturnValue({ t: (k: string) => k });
    usePremiumMock.mockReturnValue({ isPremium: false, getUpgradeUrl: () => "" });
    useDemoModeMock.mockReturnValue({ isDemoMode: false });
    useVaultMock.mockReturnValue({
      selectedEntry: apiEntry,
      beginEditEntry: vi.fn(),
      beginAddIdentity: vi.fn(),
      deleteEntry: vi.fn().mockResolvedValue(true),
      fillCredentials: vi.fn(),
      fillIdentity: vi.fn(),
      fillBusy: false,
      recordEntryUse: vi.fn(),
      address: "0xabc"
    });
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: { getURL: vi.fn((p: string) => "chrome-extension://ext/" + p) },
      storage: {
        local: {
          get: vi.fn((_k: unknown, cb?: (r: unknown) => void) => {
            if (cb) cb({});
            return Promise.resolve({});
          }),
          set: vi.fn().mockResolvedValue(undefined)
        }
      },
      tabs: { create: vi.fn() }
    };
  });

  it("shows the label, the masked key, the service URL, the note and the expiry", () => {
    render(<DetailPane />);

    expect(screen.getByText("OpenRouter")).toBeDefined();
    // The key is masked by default.
    expect(screen.queryByText("sk-or-v1-secret")).toBeNull();
    expect(screen.getByText("https://openrouter.ai/api/v1")).toBeDefined();
    expect(screen.getByText("usage perso")).toBeDefined();
    expect(screen.getByText("90 j")).toBeDefined();
  });

  it("reveals the key only on explicit toggle", () => {
    render(<DetailPane />);
    fireEvent.click(screen.getByRole("button", { name: "common.see" }));
    expect(screen.getByText("sk-or-v1-secret")).toBeDefined();
  });
});
