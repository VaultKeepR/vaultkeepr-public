import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { EditForm } from "./EditForm";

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

beforeEach(() => {
  vi.clearAllMocks();
  useLocaleMock.mockReturnValue({ t: (k: string) => k, locale: "en" });
  usePremiumMock.mockReturnValue({ isPremium: true, getUpgradeUrl: () => "" });
});

describe("EditForm — exact password and i18n", () => {
  it("preserves leading and trailing spaces when saving a password", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    const entry = {
      id: "e1",
      folder: "identifiants",
      url: "https://example.com",
      username: "alice",
      password: "old password",
      favorite: false,
      tags: []
    };
    useVaultMock.mockReturnValue({
      editEntryId: "e1",
      setEditFormOpen: vi.fn(),
      setEditEntryId: vi.fn(),
      entries: [entry],
      addOrUpdateEntry,
      customFolders: [],
      setCustomFolders: vi.fn(),
      address: "0xabc"
    });

    render(<EditForm />);
    fireEvent.change(screen.getByPlaceholderText("passwordGenerator.placeholder"), {
      target: { value: "  keep  spaces  " }
    });
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));

    await waitFor(() => expect(addOrUpdateEntry).toHaveBeenCalledTimes(1));
    expect(addOrUpdateEntry.mock.calls[0][0].password).toBe("  keep  spaces  ");
  });

  it("uses the translated i18n key for the seed phrase error", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    const entry = {
      id: "s1",
      folder: "seeds",
      url: "",
      username: "",
      password: "",
      notes: ""
    };
    useVaultMock.mockReturnValue({
      editEntryId: "s1",
      setEditFormOpen: vi.fn(),
      setEditEntryId: vi.fn(),
      entries: [entry],
      addOrUpdateEntry,
      customFolders: [],
      setCustomFolders: vi.fn(),
      address: "0xabc"
    });

    render(<EditForm />);
    await waitFor(() =>
      expect(screen.getByPlaceholderText("seed.walletNamePlaceholder")).toBeTruthy()
    );
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));
    expect(toastMock).toHaveBeenCalledWith("seed.phraseRequired");
    expect(addOrUpdateEntry).not.toHaveBeenCalled();
  });

  it("sends explicit clears for login fields the user emptied", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    useVaultMock.mockReturnValue({
      editEntryId: "e1",
      setEditFormOpen: vi.fn(),
      setEditEntryId: vi.fn(),
      entries: [{
        id: "e1", folder: "identifiants", url: "https://example.com",
        username: "test", password: "example", customGroup: "work",
        notes: "old note", totpSecret: "test-totp"
      }],
      addOrUpdateEntry,
      customFolders: ["work"],
      setCustomFolders: vi.fn()
    });

    render(<EditForm />);
    fireEvent.change(screen.getByLabelText("addForm.customGroupLabel"), { target: { value: "" } });
    fireEvent.change(screen.getByPlaceholderText("addForm.notesPlaceholder"), { target: { value: "" } });
    fireEvent.change(screen.getByPlaceholderText("addForm.totpSecretPlaceholder"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));

    await waitFor(() => expect(addOrUpdateEntry).toHaveBeenCalledWith(
      expect.objectContaining({ id: "e1", customGroup: null, notes: null, totpSecret: null })
    ));
  });

  it("sends explicit clears for an API key note and expiry", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    useVaultMock.mockReturnValue({
      editEntryId: "api1",
      setEditFormOpen: vi.fn(),
      setEditEntryId: vi.fn(),
      entries: [{
        id: "api1", folder: "api", url: "", title: "Test", username: "",
        password: "example", notes: "old note", passwordMaxAgeDays: 30,
        passwordChangedAt: Date.now()
      }],
      addOrUpdateEntry,
      customFolders: [],
      setCustomFolders: vi.fn()
    });

    render(<EditForm />);
    fireEvent.change(screen.getByPlaceholderText("apiEntry.notePlaceholder"), { target: { value: "" } });
    fireEvent.change(screen.getByPlaceholderText("apiEntry.expirationDaysPlaceholder"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));

    await waitFor(() => expect(addOrUpdateEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "api1", notes: null, passwordMaxAgeDays: null, passwordChangedAt: null
      })
    ));
  });
});
