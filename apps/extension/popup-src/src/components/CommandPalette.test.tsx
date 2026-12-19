import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CommandPalette } from "./CommandPalette";

const useVaultMock = vi.fn();
const useLocaleMock = vi.fn();
const copyWithAutoClearMock = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));
vi.mock("../context/LocaleContext", () => ({
  useLocale: () => useLocaleMock()
}));
vi.mock("../lib/secureClipboard", () => ({
  copyWithAutoClear: (...args: unknown[]) => copyWithAutoClearMock(...args)
}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args)
  })
}));

const entries = [
  {
    id: "api1",
    folder: "api",
    title: "OpenRouter",
    url: "",
    username: "",
    password: "sk-secret",
    notes: ""
  },
  {
    id: "login1",
    folder: "identifiants",
    url: "https://github.com",
    username: "alice",
    password: "pw",
    notes: ""
  }
];

beforeEach(() => {
  vi.clearAllMocks();
  copyWithAutoClearMock.mockResolvedValue(undefined);
  useLocaleMock.mockReturnValue({ t: (k: string) => k });
  useVaultMock.mockReturnValue({
    entries,
    setSelectedEntryId: vi.fn(),
    setSettingsOpen: vi.fn()
  });
  Element.prototype.scrollIntoView = vi.fn();
  if (!globalThis.requestAnimationFrame) {
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    }) as any;
  }
});

describe("CommandPalette — title search and clipboard auto-clear", () => {
  it("finds API keys by their title/name", () => {
    render(<CommandPalette isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText("commandPalette.searchPlaceholder"), {
      target: { value: "openrouter" }
    });
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.queryByText("github.com")).toBeNull();
    expect(screen.getAllByTitle("commandPalette.copyPassword")).toHaveLength(1);
  });

  it("copies passwords through copyWithAutoClear", async () => {
    render(<CommandPalette isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getAllByTitle("commandPalette.copyPassword")[0]);
    await waitFor(() =>
      expect(copyWithAutoClearMock).toHaveBeenCalledWith("sk-secret")
    );
    expect(toastSuccess).toHaveBeenCalledWith("common.password common.copied");
  });
});
