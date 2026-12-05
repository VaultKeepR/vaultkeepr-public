import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM } from "./test-helper";





describe("webauthn-conditional", () => {
  beforeEach(() => {
    setupDOM();
    globalThis.chrome = {
      runtime: {
        id: "test-id",
        sendMessage: vi.fn((_msg: unknown, cb: (r: unknown) => void) => {
          cb({ ok: false });
        })
      }
    } as any;
  });

  it("exports handleConditionalGetRequest", async () => {
    const mod = await import("./webauthn-conditional");
    expect(typeof mod.handleConditionalGetRequest).toBe("function");
  });

  it("sends GET_RESPONSE with useNative when no passkeys available", async () => {
    const postMessageSpy = vi.spyOn(window, "postMessage");

    const { handleConditionalGetRequest } = await import(
      "./webauthn-conditional"
    );

    await handleConditionalGetRequest({
      requestId: "test-req-1",
      origin: "https://example.com",
      rpId: "example.com",
      inputElement: {
        id: "username",
        name: "username",
        rect: { top: 100, left: 200, width: 300, height: 40 }
      }
    });

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "GET_RESPONSE",
        useNative: true,
        requestId: "test-req-1"
      }),
      expect.any(String)
    );
  });
});