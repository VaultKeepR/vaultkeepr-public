








import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { SyncConflictDescriptor } from "./useSyncConflict";

const sendMessageMock = vi.fn();
const useVaultMock = vi.fn();

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args)
}));

vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));


import { useSyncConflict } from "./useSyncConflict";

const SAMPLE_CONFLICT: SyncConflictDescriptor = {
  detectedAt: 1700000000000,
  remoteUpdatedAt: 1700000001000,
  localUpdatedAt: 1700000000500,
  remoteCid: "bafyremote",
  localCid: "bafylocal"
};

describe("useSyncConflict (P1-3)", () => {
  beforeEach(() => {
    sendMessageMock.mockReset();
    useVaultMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not poll when no address is set", async () => {
    useVaultMock.mockReturnValue({ address: undefined });
    sendMessageMock.mockResolvedValue(null);

    renderHook(() => useSyncConflict());


    await new Promise((r) => setTimeout(r, 20));
    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it("polls GET_SYNC_CONFLICT on mount when address is set", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.mockResolvedValue(null);

    renderHook(() => useSyncConflict());

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith({
        type: "GET_SYNC_CONFLICT",
        address: "0xabc"
      });
    });
  });

  it("exposes the descriptor returned by the background", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.mockResolvedValue(SAMPLE_CONFLICT);

    const { result } = renderHook(() => useSyncConflict());

    await waitFor(() => {
      expect(result.current.conflict).toEqual(SAMPLE_CONFLICT);
    });
  });

  it("treats a null response as no conflict", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.mockResolvedValue(null);

    const { result } = renderHook(() => useSyncConflict());

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalled();
    });
    expect(result.current.conflict).toBeNull();
  });

  it("clears conflict and sends RESOLVE_SYNC_CONFLICT on dismiss", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.
    mockResolvedValueOnce(SAMPLE_CONFLICT).
    mockResolvedValueOnce({ ok: true });

    const { result } = renderHook(() => useSyncConflict());

    await waitFor(() => {
      expect(result.current.conflict).toEqual(SAMPLE_CONFLICT);
    });

    await act(async () => {
      await result.current.dismiss();
    });

    expect(sendMessageMock).toHaveBeenCalledWith({
      type: "RESOLVE_SYNC_CONFLICT",
      address: "0xabc"
    });
    expect(result.current.conflict).toBeNull();
  });

  it("refresh() re-queries the background", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.mockResolvedValue(null);

    const { result } = renderHook(() => useSyncConflict());

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(sendMessageMock).toHaveBeenCalledTimes(2);
  });

  it("tolerates sendMessage errors (returns null, no throw)", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.mockRejectedValue(new Error("network"));

    const { result } = renderHook(() => useSyncConflict());

    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.conflict).toBeNull();
  });

  it("polls periodically (5s interval)", { timeout: 15_000 }, async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    useVaultMock.mockReturnValue({ address: "0xabc" });
    sendMessageMock.mockResolvedValue(null);

    const { unmount } = renderHook(() => useSyncConflict());
    try {
      expect(sendMessageMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_500);
      });
      expect(sendMessageMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      unmount();
    }
  });

  it("de-duplicates concurrent in-flight refresh calls", async () => {
    useVaultMock.mockReturnValue({ address: "0xabc" });
    let resolvePoll: (v: SyncConflictDescriptor | null) => void = () => {};
    sendMessageMock.mockImplementation(
      () => new Promise<SyncConflictDescriptor | null>((res) => {
        resolvePoll = res;
      })
    );

    const { result } = renderHook(() => useSyncConflict());


    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledTimes(1);
    });


    await act(async () => {
      void result.current.refresh();
      void result.current.refresh();
    });


    await act(async () => {
      resolvePoll(null);
    });


    expect(sendMessageMock).toHaveBeenCalledTimes(1);
  });
});
