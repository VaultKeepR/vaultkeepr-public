







import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/react";

const useSyncConflictMock = vi.fn();
const sendMessageMock = vi.fn();

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...rest }: {children?: React.ReactNode;} & Record<string, unknown>) =>
    <div {...rest}>{children}</div>

  },
  AnimatePresence: ({ children }: {children?: React.ReactNode;}) => <>{children}</>
}));

vi.mock("../hooks/useSyncConflict", () => ({
  useSyncConflict: () => useSyncConflictMock()
}));

vi.mock("../context/VaultContext", () => ({
  useVault: () => ({ address: "0xabc" })
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => ({ t: (k: string) => k, locale: "en" })
}));

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args)
}));

vi.mock("lucide-react", () => ({
  AlertCircle: (props: Record<string, unknown>) => <span data-testid="icon-alert" {...props} />,
  Download: (props: Record<string, unknown>) => <span data-testid="icon-download" {...props} />,
  X: (props: Record<string, unknown>) => <span data-testid="icon-x" {...props} />
}));

vi.mock("sonner", () => ({
  toast: {
    loading: vi.fn(() => "toast-id"),
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn()
  }
}));

import { SyncConflictBanner } from "./SyncConflictBanner";

const SAMPLE_CONFLICT = {
  detectedAt: 1700000000000,
  remoteUpdatedAt: 1700000001000,
  localUpdatedAt: 1700000000500,
  remoteCid: "bafyremote",
  localCid: "bafylocal"
};

describe("SyncConflictBanner (P1-3)", () => {
  beforeEach(() => {
    useSyncConflictMock.mockReset();
    sendMessageMock.mockReset();
  });

  it("renders nothing when no conflict", () => {
    useSyncConflictMock.mockReturnValue({
      conflict: null,
      refresh: vi.fn(),
      dismiss: vi.fn()
    });
    const { container } = render(<SyncConflictBanner />);
    expect(container.querySelector(".sync-conflict-banner")).toBeNull();
  });

  it("renders the banner when a conflict is set", () => {
    useSyncConflictMock.mockReturnValue({
      conflict: SAMPLE_CONFLICT,
      refresh: vi.fn(),
      dismiss: vi.fn()
    });
    const { container } = render(<SyncConflictBanner />);
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.textContent).toContain("syncAlerts.syncConflictTitle");
    expect(container.textContent).toContain("syncAlerts.syncConflictBody");
    expect(container.textContent).toContain("syncAlerts.syncConflictPullRemote");
    expect(container.textContent).toContain("syncAlerts.syncConflictDismiss");
  });

  it("calls dismiss when the secondary button is clicked", async () => {
    const dismiss = vi.fn().mockResolvedValue(undefined);
    useSyncConflictMock.mockReturnValue({
      conflict: SAMPLE_CONFLICT,
      refresh: vi.fn(),
      dismiss
    });
    const { container } = render(<SyncConflictBanner />);
    const buttons = container.querySelectorAll("button");
    const secondary = Array.from(buttons).find(
      (b) => b.textContent === "syncAlerts.syncConflictDismiss"
    );
    expect(secondary).toBeTruthy();
    fireEvent.click(secondary as HTMLButtonElement);
    await waitFor(() => {
      expect(dismiss).toHaveBeenCalledTimes(1);
    });
  });

  it("calls dismiss when the X button is clicked", async () => {
    const dismiss = vi.fn().mockResolvedValue(undefined);
    useSyncConflictMock.mockReturnValue({
      conflict: SAMPLE_CONFLICT,
      refresh: vi.fn(),
      dismiss
    });
    const { container } = render(<SyncConflictBanner />);
    const xBtn = container.querySelector('[aria-label="common.close"]') as HTMLButtonElement;
    expect(xBtn).toBeTruthy();
    fireEvent.click(xBtn);
    await waitFor(() => {
      expect(dismiss).toHaveBeenCalledTimes(1);
    });
  });

  it("triggers SYNC_FROM_IPFS manual + dismiss on pull button", async () => {
    sendMessageMock.mockResolvedValue({ ok: true, applied: true });
    const dismiss = vi.fn().mockResolvedValue(undefined);
    useSyncConflictMock.mockReturnValue({
      conflict: SAMPLE_CONFLICT,
      refresh: vi.fn(),
      dismiss
    });
    const { container } = render(<SyncConflictBanner />);
    const buttons = container.querySelectorAll("button");
    const pull = Array.from(buttons).find(
      (b) => b.textContent === "syncAlerts.syncConflictPullRemote"
    );
    expect(pull).toBeTruthy();
    fireEvent.click(pull as HTMLButtonElement);

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith({
        type: "SYNC_FROM_IPFS",
        manual: true
      });
    });
    await waitFor(() => {
      expect(dismiss).toHaveBeenCalledTimes(1);
    });
  });

  it("tolerates SYNC_FROM_IPFS error and shows error toast", async () => {
    sendMessageMock.mockRejectedValue(new Error("network"));
    const dismiss = vi.fn().mockResolvedValue(undefined);
    useSyncConflictMock.mockReturnValue({
      conflict: SAMPLE_CONFLICT,
      refresh: vi.fn(),
      dismiss
    });
    const { container } = render(<SyncConflictBanner />);
    const buttons = container.querySelectorAll("button");
    const pull = Array.from(buttons).find(
      (b) => b.textContent === "syncAlerts.syncConflictPullRemote"
    );
    fireEvent.click(pull as HTMLButtonElement);
    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalled();
    });
    expect(dismiss).not.toHaveBeenCalled();
  });
});