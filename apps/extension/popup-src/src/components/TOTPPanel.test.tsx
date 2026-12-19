import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import TOTPPanel from "./TOTPPanel";

const useVaultMock = vi.fn();
const useLocaleMock = vi.fn();
const usePremiumMock = vi.fn();
const copyWithAutoClearMock = vi.fn();
const toastSuccess = vi.fn();

vi.mock("@vaultkeepr/core", () => ({
  getTOTPCode: () => "123456",
  getTOTPRemainingSeconds: () => 15
}));
vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));
vi.mock("../context/LocaleContext", () => ({
  useLocale: () => useLocaleMock()
}));
vi.mock("../hooks/usePremium", () => ({
  usePremium: () => usePremiumMock()
}));
vi.mock("../lib/secureClipboard", () => ({
  copyWithAutoClear: (...args: unknown[]) => copyWithAutoClearMock(...args)
}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: vi.fn()
  })
}));

beforeEach(() => {
  vi.clearAllMocks();
  copyWithAutoClearMock.mockResolvedValue(undefined);
  useLocaleMock.mockReturnValue({ t: (k: string) => k });
  usePremiumMock.mockReturnValue({ isPremium: true, getUpgradeUrl: () => "" });
});

describe("TOTPPanel — clipboard auto-clear and i18n", () => {
  it("copies TOTP codes through copyWithAutoClear", async () => {
    useVaultMock.mockReturnValue({
      entries: [
        {
          id: "t1",
          folder: "identifiants",
          url: "https://example.com/login",
          username: "alice",
          password: "pw",
          totpSecret: "JBSWY3DPEHPK3PXP"
        }
      ],
      address: "0xabc",
      currentTabUrl: "https://example.com/dashboard"
    });
    render(<TOTPPanel />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() =>
      expect(copyWithAutoClearMock).toHaveBeenCalledWith("123456")
    );
    expect(toastSuccess).toHaveBeenCalledWith("common.copied");
  });

  it("renders the translated empty hint and singular per-site count", () => {
    useVaultMock.mockReturnValue({
      entries: [],
      address: "0xabc",
      currentTabUrl: ""
    });
    const { unmount } = render(<TOTPPanel />);
    expect(screen.getByText("totp.emptyHint")).toBeTruthy();
    unmount();

    useVaultMock.mockReturnValue({
      entries: [
        {
          id: "t1",
          folder: "identifiants",
          url: "https://example.com/login",
          username: "alice",
          password: "pw",
          totpSecret: "JBSWY3DPEHPK3PXP"
        }
      ],
      address: "0xabc",
      currentTabUrl: "https://example.com/dashboard"
    });
    render(<TOTPPanel />);
    expect(screen.getByText("totp.codesForSite")).toBeTruthy();
  });
});
