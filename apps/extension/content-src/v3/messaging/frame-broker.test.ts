



import { describe, it, expect, beforeEach } from "vitest";
import { FrameMessageBroker } from "./frame-broker";

describe("FrameMessageBroker", () => {
  let broker: FrameMessageBroker;
  beforeEach(() => {
    broker = new FrameMessageBroker({ authKey: "vk-test", allowedOrigins: ["https://example.com"] });
  });

  it("dispatches a registered handler on matching postMessage", () => {
    let received: unknown = null;
    broker.register("VK_PING", (data) => {
      received = data;
      return { ok: true };
    });

    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", requestId: "req-1", payload: { foo: 1 } },
        origin: "https://example.com",
        source: window
      })
    );
    expect(received).toEqual({ foo: 1 });
  });

  it("ignores messages from a non-allowed origin", () => {
    let called = false;
    broker.register("VK_PING", () => {
      called = true;
      return null;
    });
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", payload: {} },
        origin: "https://evil.example",
        source: window
      })
    );
    expect(called).toBe(false);
  });

  it("ignores messages with the wrong key", () => {
    let called = false;
    broker.register("VK_PING", () => {
      called = true;
      return null;
    });
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "WRONG-KEY", payload: {} },
        origin: "https://example.com"
      })
    );
    expect(called).toBe(false);
  });

  it("ignores messages with no key", () => {
    let called = false;
    broker.register("VK_PING", () => {
      called = true;
      return null;
    });
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", payload: {} },
        origin: "https://example.com"
      })
    );
    expect(called).toBe(false);
  });

  it("returns a response when the handler returns synchronously", () => {
    let responseReceived: unknown = null;
    broker.register("VK_PING", () => {
      return { answer: 42 };
    });

    const origPostMessage = window.postMessage;
    window.postMessage = function (msg: unknown) {
      const m = msg as {type?: string;requestId?: string;payload?: unknown;};
      if (m.type === "VK_PING_RESPONSE" && m.requestId === "req-1") {
        responseReceived = m.payload;
      }
      return origPostMessage.apply(this, arguments as never);
    };
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", requestId: "req-1", payload: {} },
        origin: "https://example.com",
        source: window
      })
    );
    expect(responseReceived).toEqual({ answer: 42 });
    window.postMessage = origPostMessage;
  });

  it("returns a response when the handler returns a Promise", async () => {
    broker.register("VK_PING", async () => {
      return { async: true };
    });
    const origPostMessage = window.postMessage;
    let responseReceived: unknown = null;
    window.postMessage = function (msg: unknown) {
      const m = msg as {type?: string;requestId?: string;payload?: unknown;};
      if (m.type === "VK_PING_RESPONSE" && m.requestId === "req-1") {
        responseReceived = m.payload;
      }
      return origPostMessage.apply(this, arguments as never);
    };
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", requestId: "req-1", payload: {} },
        origin: "https://example.com",
        source: window
      })
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(responseReceived).toEqual({ async: true });
    window.postMessage = origPostMessage;
  });

  it("catches handler errors and posts an error response", () => {
    broker.register("VK_FAIL", () => {
      throw new Error("boom");
    });
    const origPostMessage = window.postMessage;
    let responseReceived: unknown = null;
    window.postMessage = function (msg: unknown) {
      const m = msg as {type?: string;requestId?: string;payload?: unknown;};
      if (m.type === "VK_FAIL_RESPONSE" && m.requestId === "req-1") {
        responseReceived = m.payload;
      }
      return origPostMessage.apply(this, arguments as never);
    };
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_FAIL", key: "vk-test", requestId: "req-1", payload: {} },
        origin: "https://example.com",
        source: window
      })
    );
    expect((responseReceived as {error?: string;})?.error).toBe("boom");
    window.postMessage = origPostMessage;
  });

  it("unregister removes a handler", () => {
    let called = false;
    const unregister = broker.register("VK_PING", () => {
      called = true;
      return null;
    });
    unregister();
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", requestId: "req-1", payload: {} },
        origin: "https://example.com",
        source: window
      })
    );
    expect(called).toBe(false);
  });

  it("dispose removes the listener", () => {
    let called = false;
    broker.register("VK_PING", () => {
      called = true;
      return null;
    });
    broker.dispose();
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", requestId: "req-1", payload: {} },
        origin: "https://example.com",
        source: window
      })
    );
    expect(called).toBe(false);
  });

  it("requires an explicit target origin", async () => {
    await expect(broker.request("VK_PING", window, {}, "*")).rejects.toBeInstanceOf(TypeError);
  });

  it("ignores a message whose source was never contacted", () => {
    let called = false;
    broker.register("VK_PING", () => {
      called = true;
      return null;
    });
    const foreign = { postMessage: () => {} } as unknown as Window;
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", payload: {} },
        origin: "https://example.com",
        source: foreign
      })
    );
    expect(called).toBe(false);
  });

  it("does not answer a window it did not contact", () => {
    let answered = false;
    broker.register("VK_PING", () => ({ answer: 1 }));
    const foreign = {
      postMessage: () => {
        answered = true;
      }
    } as unknown as Window;
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "VK_PING", key: "vk-test", requestId: "req-1", payload: {} },
        origin: "https://example.com",
        source: foreign
      })
    );
    expect(answered).toBe(false);
  });

  it("lists registered types", () => {
    broker.register("VK_A", () => null);
    broker.register("VK_B", () => null);
    expect(broker.types).toContain("VK_A");
    expect(broker.types).toContain("VK_B");
  });
});