









import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { setupDOM } from "../../../tests/helpers/dom-mock";

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com");
  sessionStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("context-guard", () => {
  it("isExtensionContextAlive returns true when chrome.runtime.id is set", async () => {
    (globalThis as any).chrome = { runtime: { id: "test-id" } };
    const { isExtensionContextAlive } = await import("./context-guard");
    expect(isExtensionContextAlive()).toBe(true);
  });

  it("isExtensionContextAlive returns false when chrome is undefined", async () => {
    (globalThis as any).chrome = undefined;
    const { isExtensionContextAlive } = await import("./context-guard");
    expect(isExtensionContextAlive()).toBe(false);
  });

  it("isExtensionContextAlive returns false when runtime.id is missing", async () => {
    (globalThis as any).chrome = { runtime: {} };
    const { isExtensionContextAlive } = await import("./context-guard");
    expect(isExtensionContextAlive()).toBe(false);
  });

  it("safeSendMessage sends when the context is alive", async () => {
    const sendMessage = vi.fn((_msg: unknown, cb: (r: unknown) => void) => {
      cb({ ok: true });
      return true;
    });
    (globalThis as any).chrome = { runtime: { id: "test-id", sendMessage, lastError: null } };
    const { safeSendMessage } = await import("./context-guard");
    const cb = vi.fn();
    const result = safeSendMessage({ type: "PING" }, cb);
    expect(result).toBe(true);
    expect(sendMessage).toHaveBeenCalled();
    expect(cb).toHaveBeenCalledWith({ ok: true });
  });

  it("safeSendMessage triggers recovery when the context is dead", async () => {
    (globalThis as any).chrome = undefined;
    const reloadSpy = vi.spyOn(globalThis as any, "location", "get").mockReturnValue({
      reload: vi.fn()
    });
    const { safeSendMessage } = await import("./context-guard");
    const result = safeSendMessage({ type: "PING" });
    expect(result).toBe(false);

    await new Promise((r) => setTimeout(r, 10));
    expect(reloadSpy).toHaveBeenCalled();
  });

  it("safeSendMessage triggers recovery when sendMessage throws", async () => {
    const sendMessage = vi.fn(() => {
      throw new Error("Extension context invalidated");
    });
    (globalThis as any).chrome = { runtime: { id: "test-id", sendMessage, lastError: null } };
    const reloadSpy = vi.spyOn(globalThis as any, "location", "get").mockReturnValue({
      reload: vi.fn()
    });
    const { safeSendMessage } = await import("./context-guard");
    const result = safeSendMessage({ type: "PING" });
    expect(result).toBe(false);
    await new Promise((r) => setTimeout(r, 10));
    expect(reloadSpy).toHaveBeenCalled();
  });
});