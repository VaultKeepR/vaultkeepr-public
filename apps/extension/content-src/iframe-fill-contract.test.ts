import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestFillInIframe } from "./iframe-messenger";

let reply: ((response: unknown) => void) | undefined;
const sendMessage = vi.fn();
beforeEach(() => {
  reply = undefined;
  sendMessage.mockReset().mockImplementation((_message, callback) => { reply = callback; });
  vi.stubGlobal("chrome", { runtime: { id: "synthetic-contract", lastError: null, sendMessage } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("iframe fill completion", () => {
  it("waits for the targeted frame response before reporting success", async () => {
    const pending = requestFillInIframe(7, "audit-user", "SYNTHETIC_FILL_VALUE", "https://example.com");
    expect(pending).toBeInstanceOf(Promise);
    expect(sendMessage.mock.calls[0][0]).toMatchObject({ type: "FILL_LOGIN_FRAME", sourceFrameId: 7, entryUrl: "https://example.com" });
    reply!({ success: true });
    expect(await pending).toBe(true);
  });

  it("propagates an origin or field failure from the child frame", async () => {
    const pending = requestFillInIframe(7, "audit-user", "SYNTHETIC_FILL_VALUE", "https://example.com");
    reply!({ success: false, error: "origin-mismatch" });
    expect(await pending).toBe(false);
  });

  it("does not turn an empty response into successful fill", async () => {
    const pending = requestFillInIframe(7, "audit-user", "SYNTHETIC_FILL_VALUE", "https://example.com");
    reply!(undefined);
    expect(await pending).toBe(false);
  });

  it("rejects missing or invalid destination ids without broadcasting secrets", async () => {
    expect(await requestFillInIframe(null, "audit-user", "SYNTHETIC_FILL_VALUE", "https://example.com")).toBe(false);
    expect(await requestFillInIframe(0, "audit-user", "SYNTHETIC_FILL_VALUE", "https://example.com")).toBe(false);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("fails closed if no response arrives", async () => {
    vi.useFakeTimers();
    const pending = requestFillInIframe(7, "audit-user", "SYNTHETIC_FILL_VALUE", "https://example.com");
    await vi.advanceTimersByTimeAsync(5000);
    expect(await pending).toBe(false);
  });
});
