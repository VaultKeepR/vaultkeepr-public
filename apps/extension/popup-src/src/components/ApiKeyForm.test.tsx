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

describe("AddForm — API key category", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLocaleMock.mockReturnValue({ t: (k: string) => k, locale: "fr" });
    usePremiumMock.mockReturnValue({ isPremium: false, getUpgradeUrl: () => "" });
  });

  it("builds the same entry shape as the mobile apiKeyToEntry", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    useVaultMock.mockReturnValue({
      setAddFormOpen: vi.fn(),
      currentGroup: "api",
      addOrUpdateEntry,
      currentTabUrl: "",
      customFolders: [],
      setCustomFolders: vi.fn(),
      address: "0xabc"
    });

    render(<AddForm />);

    // The API key category is the selected group: the login form is gone.
    const groupSelect = screen.getByLabelText("addForm.group") as HTMLSelectElement;
    expect(groupSelect.value).toBe("api");
    expect(screen.queryByText("addForm.username")).toBeNull();
    expect(screen.queryByText("addForm.password")).toBeNull();

    fireEvent.change(screen.getByPlaceholderText("apiEntry.labelPlaceholder"), {
      target: { value: "OpenRouter" }
    });
    fireEvent.change(screen.getByPlaceholderText("apiEntry.keyPlaceholder"), {
      target: { value: "sk-or-v1-secret" }
    });
    fireEvent.change(screen.getByPlaceholderText("apiEntry.serviceUrlPlaceholder"), {
      target: { value: "https://openrouter.ai/api/v1" }
    });
    fireEvent.change(screen.getByPlaceholderText("apiEntry.notePlaceholder"), {
      target: { value: "usage perso" }
    });
    fireEvent.change(screen.getByPlaceholderText("apiEntry.expirationDaysPlaceholder"), {
      target: { value: "90" }
    });

    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));

    await waitFor(() => expect(addOrUpdateEntry).toHaveBeenCalledTimes(1));
    const entry = addOrUpdateEntry.mock.calls[0][0];
    expect(entry.folder).toBe("api");
    expect(entry.title).toBe("OpenRouter");
    expect(entry.username).toBe("");
    expect(entry.password).toBe("sk-or-v1-secret");
    expect(entry.url).toBe("https://openrouter.ai/api/v1");
    expect(entry.notes).toBe("usage perso");
    expect(entry.notesMasked).toBe(false);
    expect(entry.passwordMaxAgeDays).toBe(90);
    expect(typeof entry.passwordChangedAt).toBe("number");
  });

  it("refuses to save without a label or a key", async () => {
    const addOrUpdateEntry = vi.fn().mockResolvedValue(true);
    useVaultMock.mockReturnValue({
      setAddFormOpen: vi.fn(),
      currentGroup: "api",
      addOrUpdateEntry,
      currentTabUrl: "",
      customFolders: [],
      setCustomFolders: vi.fn(),
      address: "0xabc"
    });

    render(<AddForm />);
    fireEvent.click(screen.getByRole("button", { name: "addForm.save" }));

    expect(toastMock).toHaveBeenCalledWith("apiEntry.errorRequired");
    expect(addOrUpdateEntry).not.toHaveBeenCalled();
  });
});
