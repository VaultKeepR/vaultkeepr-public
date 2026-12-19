import { afterEach, describe, expect, it, vi } from "vitest";
import { CLI_SYNC_TIMEOUT_MS, createHttpSyncTransport, type FetchLike } from "../transport";

afterEach(() => {
  vi.useRealTimers();
});

describe("CLI sync transport timeout", () => {
  it("fails a blocked upload request after the timeout", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(() => new Promise(() => {})) as unknown as FetchLike;
    const transport = createHttpSyncTransport({
      apiBase: "https://example.test",
      account: {
        address: "0x1234567890abcdef1234567890abcdef12345678",
        signMessage: vi.fn(async () => "0xsig")
      } as any,
      fetchImpl
    });
    const pending = expect(transport.uploadPayload("{}", "0x1234567890abcdef1234567890abcdef12345678")).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(CLI_SYNC_TIMEOUT_MS + 1);
    await pending;
  });
});
