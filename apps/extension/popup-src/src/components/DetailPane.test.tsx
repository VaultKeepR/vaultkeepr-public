import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DetailPane } from "./DetailPane";

const sendMessageMock = vi.fn();
const useVaultMock = vi.fn();
const usePremiumMock = vi.fn();
const useLocaleMock = vi.fn();
const useDemoModeMock = vi.fn();

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args),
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
      div: ({ children, ...props }: any) => React.createElement("div", { "data-motion": true, ...props }, children)
    },
    AnimatePresence: ({ children }: any) => React.createElement(React.Fragment, {}, children),
    useReducedMotion: () => false
  };
});

const identityEntry = {
  id: "id-1",
  folder: "identites",
  url: "",
  username: "",
  password: "",
  notes: JSON.stringify({ email: "support@vaultkeepr.xyz" })
};

describe("DetailPane identity delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLocaleMock.mockReturnValue({ t: (k: string) => k });
    usePremiumMock.mockReturnValue({ isPremium: false, getUpgradeUrl: () => "" });
    useDemoModeMock.mockReturnValue({ isDemoMode: false });
    useVaultMock.mockReturnValue({
      selectedEntry: identityEntry,
      beginEditEntry: vi.fn(),
      beginAddIdentity: vi.fn(),
      deleteEntry: vi.fn().mockResolvedValue(true),
      fillCredentials: vi.fn(),
      fillIdentity: vi.fn(),
      fillBusy: false,
      recordEntryUse: vi.fn(),
      address: "0xabc"
    });
    sendMessageMock.mockResolvedValue({ ok: true });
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

  it("opens confirm dialog and calls deleteEntry on trash click", async () => {
    render(<DetailPane />);

    fireEvent.click(screen.getByRole("button", { name: "detailPane.delete" }));

    const dialogMsg = await screen.findByText("detailPane.deleteIdentity");
    expect(dialogMsg).toBeDefined();

    const confirmBtn = screen.getAllByRole("button", { name: "common.delete" }).pop()!;
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(useVaultMock().deleteEntry).toHaveBeenCalledWith(identityEntry);
    });
  });
});
