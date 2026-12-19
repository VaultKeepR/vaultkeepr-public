import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AddForm } from "./AddForm";

const useVaultMock = vi.fn();
const usePremiumMock = vi.fn();
const useLocaleMock = vi.fn();
const toastMock = vi.fn();

vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));
vi.mock("../hooks/usePremium", () => ({
  usePremium: () => usePremiumMock()
}));
vi.mock("../context/LocaleContext", () => ({
  useLocale: () => useLocaleMock()
}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: (...args: unknown[]) => toastMock(...args),
    success: vi.fn()
  })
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

function vaultMock(overrides: Record<string, unknown> = {}) {
  return {
    setAddFormOpen: vi.fn(),
    currentGroup: "identifiants",
    addOrUpdateEntry: vi.fn().mockResolvedValue(true),
    currentTabUrl: "",
    customFolders: [],
    setCustomFolders: vi.fn(),
    address: "0xabc",
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useLocaleMock.mockReturnValue({ t: (k: string) => k, locale: "en" });
  usePremiumMock.mockReturnValue({ isPremium: false, getUpgradeUrl: () => "" });
});

describe("AddForm — password spaces and i18n", () => {
  it("preserves leading and trailing spaces in the password", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    useVaultMock.mockReturnValue(vaultMock({ addOrUpdateEntry }));
    render(<AddForm />);

    const passwordInput = screen.getByPlaceholderText("passwordGenerator.placeholder");
    fireEvent.change(passwordInput, { target: { value: "  space pass  " } });
    fireEvent.change(screen.getByPlaceholderText("addEntryScreen.sitePlaceholder"), {
      target: { value: "example.com" }
    });
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));

    await waitFor(() => expect(addOrUpdateEntry).toHaveBeenCalledTimes(1));
    expect(addOrUpdateEntry.mock.calls[0][0].password).toBe("  space pass  ");
  });

  it("uses the translated i18n key for the seed phrase error", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    useVaultMock.mockReturnValue(
      vaultMock({ currentGroup: "seeds", addOrUpdateEntry })
    );
    render(<AddForm />);
    await waitFor(() =>
      expect(screen.getByPlaceholderText("seed.walletNamePlaceholder")).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));
    expect(toastMock).toHaveBeenCalledWith("seed.phraseRequired");
    expect(addOrUpdateEntry).not.toHaveBeenCalled();
  });
});
